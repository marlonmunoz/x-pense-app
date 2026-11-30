"""Automated tests for the X-PENSE API.

Run from the Server folder with the app's packages installed:

    python -m unittest testing_scripts.test_app -v

Safe by design: before the app is imported, this file points it at a temporary SQLite
database and blanks every real key (database URL, secret key, OpenAI, Resend), and any
accidental outgoing network call fails the test. Your real database and keys are never used.
"""
import itertools
import os
import sys
import tempfile
import threading
import time
import unittest
from datetime import datetime, timedelta, timezone
from unittest import mock

# 1. Neutralise the environment BEFORE the app is imported. The app calls load_dotenv(),
#    which never overrides variables that already exist, so these values win over Server/.env.
_db_fd, _db_path = tempfile.mkstemp(suffix='.db')
os.close(_db_fd)
os.environ.update({
    'DATABASE_URL': f'sqlite:///{_db_path}',
    'SECRET_KEY': 'test-secret-key-that-is-long-enough-1234567890',
    'OPENAI_API_KEY': '',
    'RESEND_API_KEY': '',
    'ADMIN_EMAIL': 'admin@test.com',
})
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import jwt  # noqa: E402
from werkzeug.security import generate_password_hash  # noqa: E402

import app as app_module  # noqa: E402
from app import app as flask_app, db  # noqa: E402
from models import User  # noqa: E402

# Never let a test run against a real database, whatever the environment says.
assert flask_app.config['SQLALCHEMY_DATABASE_URI'].startswith('sqlite:///'), 'tests must use SQLite'

PASSWORD = 'correct-horse-1'
_counter = itertools.count(1)


def tearDownModule():
    with flask_app.app_context():
        db.session.remove()
        db.engine.dispose()
    if os.path.exists(_db_path):
        os.remove(_db_path)


class ApiTestCase(unittest.TestCase):
    def setUp(self):
        n = next(_counter)
        # Each test comes from its own "visitor address", so the rate limits of one test
        # (login lockouts, sign-up caps) can never affect another.
        self.client = flask_app.test_client()
        self.client.environ_base['HTTP_X_FORWARDED_FOR'] = f'10.{n // 62500}.{(n // 250) % 250}.{n % 250 + 1}'
        patcher = mock.patch.object(app_module.requests, 'post', side_effect=AssertionError('network call attempted'))
        patcher.start()
        self.addCleanup(patcher.stop)
        patcher = mock.patch.object(app_module.requests, 'get', side_effect=AssertionError('network call attempted'))
        patcher.start()
        self.addCleanup(patcher.stop)

    # helpers
    def email(self):
        return f'user{next(_counter)}@test.com'

    def signup(self, email=None, password=PASSWORD):
        email = email or self.email()
        response = self.client.post('/register', json={'email': email, 'password': password})
        self.assertEqual(response.status_code, 201, response.get_data(as_text=True))
        body = response.get_json()
        return body['token'], body['user']

    def auth(self, token):
        return {'Authorization': f'Bearer {token}'}

    def login(self, email, password):
        return self.client.post('/login', json={'email': email, 'password': password})

    def user_row(self, email):
        with flask_app.app_context():
            return User.query.filter_by(email=email).first()

    def make_token(self, payload, key=None, algorithm='HS256'):
        return jwt.encode(payload, key or flask_app.config['SECRET_KEY'], algorithm=algorithm)


class RegistrationTests(ApiTestCase):
    def test_register_returns_a_working_token_and_never_the_password(self):
        email = self.email().upper()
        response = self.client.post('/register', json={'email': email, 'password': PASSWORD})
        self.assertEqual(response.status_code, 201)
        body = response.get_json()
        self.assertEqual(body['user']['email'], email.lower())
        self.assertEqual(body['user']['role'], 'user')
        self.assertNotIn('password', response.get_data(as_text=True).lower())
        me = self.client.get('/me', headers=self.auth(body['token']))
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.get_json()['email'], email.lower())

    def test_register_rejects_bad_input(self):
        cases = {
            'not an email': {'email': 'nope', 'password': PASSWORD},
            'missing email': {'password': PASSWORD},
            'password too short': {'email': self.email(), 'password': 'short'},
            'password too long': {'email': self.email(), 'password': 'x' * 129},
            'empty body': {},
        }
        for name, payload in cases.items():
            with self.subTest(name):
                self.assertEqual(self.client.post('/register', json=payload).status_code, 400)
        self.assertEqual(self.client.post('/register', json=['not', 'an', 'object']).status_code, 400)

    def test_duplicate_email_is_refused_even_with_different_capitals(self):
        email = self.email()
        self.signup(email)
        response = self.client.post('/register', json={'email': email.upper(), 'password': PASSWORD})
        self.assertEqual(response.status_code, 409)

    def test_only_the_admin_email_becomes_admin(self):
        _, admin = self.signup('admin@test.com')
        _, normal = self.signup()
        self.assertEqual(admin['role'], 'admin')
        self.assertEqual(normal['role'], 'user')

    def test_email_pattern_accepts_real_addresses_and_rejects_junk(self):
        pattern = app_module.EMAIL_PATTERN
        for good in ('me@example.com', 'first.last@mail.example.co.uk', 'a+tag@sub.domain.org',
                     'x@y.z', 'UPPER@Example.COM', 'name@xn--bcher-kva.de'):
            with self.subTest(good):
                self.assertTrue(pattern.match(good))
        for bad in ('no-at-sign.com', 'a@b', 'a@@b.com', 'a b@c.com', 'a@b .com', '@b.com', 'a@.com', 'a@b.'):
            with self.subTest(bad):
                self.assertFalse(pattern.match(bad))

    def test_a_hostile_email_cannot_tie_up_the_server(self):
        # A crafted address once made the pattern backtrack for about a minute (ReDoS). Both public
        # routes that look at emails must stay fast, even with a body close to the 100 KB limit.
        # It ends in "@" because the app trims spaces, and the string must still fail the pattern
        # at the very end: that is what forces the slow backtracking.
        hostile = 'a@' + '.' * 90_000 + '@'
        started = time.perf_counter()
        register = self.client.post('/register', json={'email': hostile, 'password': PASSWORD})
        with mock.patch.object(app_module, 'send_reset_email', lambda *args: None):
            forgot = self.client.post('/forgot-password', json={'email': hostile})
        elapsed = time.perf_counter() - started
        self.assertEqual(register.status_code, 400)
        self.assertEqual(forgot.status_code, 200)   # same neutral answer as for any unknown email
        self.assertLess(elapsed, 1.5, f'took {elapsed:.1f}s: the email check is slow on hostile input')

    def test_overlong_emails_are_refused(self):
        too_long = 'a' * 250 + '@example.com'
        self.assertEqual(self.client.post('/register', json={'email': too_long, 'password': PASSWORD}).status_code, 400)

    def test_signups_are_rate_limited_per_address(self):
        for _ in range(10):
            self.client.post('/register', json={'email': self.email(), 'password': PASSWORD})
        response = self.client.post('/register', json={'email': self.email(), 'password': PASSWORD})
        self.assertEqual(response.status_code, 429)
        self.assertIn('Retry-After', response.headers)


class LoginTests(ApiTestCase):
    def test_login_works_and_wrong_credentials_look_identical(self):
        email = self.email()
        self.signup(email)
        self.assertEqual(self.login(email, PASSWORD).status_code, 200)
        wrong_password = self.login(email, 'not-the-password')
        unknown_email = self.login('nobody@test.com', PASSWORD)
        self.assertEqual(wrong_password.status_code, 401)
        self.assertEqual(unknown_email.status_code, 401)
        # The same message for both, so nobody can find out which emails have accounts.
        self.assertEqual(wrong_password.get_json(), unknown_email.get_json())

    def test_repeated_wrong_passwords_lock_the_account_for_that_visitor(self):
        email = self.email()
        self.signup(email)
        for _ in range(8):
            self.assertEqual(self.login(email, 'wrong-password').status_code, 401)
        locked = self.login(email, 'wrong-password')
        self.assertEqual(locked.status_code, 429)
        self.assertIn('Retry-After', locked.headers)
        # Even the right password is refused while locked.
        self.assertEqual(self.login(email, PASSWORD).status_code, 429)

    def test_passwords_are_stored_hashed(self):
        email = self.email()
        self.signup(email)
        stored = self.user_row(email).password_hash
        self.assertNotIn(PASSWORD, stored)
        self.assertTrue(stored.startswith(('scrypt:', 'pbkdf2:')))

    def test_hashes_created_by_older_versions_still_work(self):
        # Accounts made before the Werkzeug 3 upgrade have pbkdf2 hashes. They must keep working.
        email = self.email()
        with flask_app.app_context():
            db.session.add(User(email=email, password_hash=generate_password_hash(PASSWORD, method='pbkdf2:sha256')))
            db.session.commit()
        self.assertEqual(self.login(email, PASSWORD).status_code, 200)


class TokenTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.email_address = self.email()
        self.token, self.user = self.signup(self.email_address)

    def status_with(self, header_value):
        headers = {'Authorization': header_value} if header_value is not None else {}
        return self.client.get('/goals', headers=headers).status_code

    def test_a_valid_token_is_accepted(self):
        self.assertEqual(self.status_with(f'Bearer {self.token}'), 200)

    def test_missing_or_malformed_headers_are_refused(self):
        for value in (None, '', 'Bearer', 'Bearer ', 'Bearer garbage', f'Basic {self.token}', self.token):
            with self.subTest(value):
                self.assertEqual(self.status_with(value), 401)

    def test_tampered_or_foreign_tokens_are_refused(self):
        payload = jwt.decode(self.token, options={'verify_signature': False})
        flipped = self.token[:-2] + ('AA' if not self.token.endswith('AA') else 'BB')
        cases = {
            'tampered signature': flipped,
            'signed with another key': self.make_token(payload, key='a-different-key-that-is-long-enough-123'),
            'algorithm "none"': jwt.encode(payload, None, algorithm='none'),
        }
        for name, token in cases.items():
            with self.subTest(name):
                self.assertEqual(self.status_with(f'Bearer {token}'), 401)

    def test_expired_tokens_are_refused(self):
        payload = jwt.decode(self.token, options={'verify_signature': False})
        payload['exp'] = datetime.now(timezone.utc) - timedelta(minutes=1)
        self.assertEqual(self.status_with(f'Bearer {self.make_token(payload)}'), 401)

    def test_tokens_without_the_password_version_or_for_missing_users_are_refused(self):
        payload = jwt.decode(self.token, options={'verify_signature': False})
        no_pwv = {k: v for k, v in payload.items() if k != 'pwv'}
        ghost = dict(payload, sub='999999')
        for name, claims in (('no pwv claim', no_pwv), ('user does not exist', ghost)):
            with self.subTest(name):
                self.assertEqual(self.status_with(f'Bearer {self.make_token(claims)}'), 401)

    def test_changing_the_password_logs_out_every_old_session(self):
        with flask_app.app_context():
            user = User.query.filter_by(email=self.email_address).first()
            user.password_hash = generate_password_hash('a-brand-new-password-1')
            db.session.commit()
        self.assertEqual(self.status_with(f'Bearer {self.token}'), 401)


class AccessControlTests(ApiTestCase):
    def test_public_routes_are_exactly_the_expected_ones(self):
        public = {rule.endpoint for rule in flask_app.url_map.iter_rules()
                  if rule.endpoint in app_module.PUBLIC_ENDPOINTS}
        # If you add a public route on purpose, add it here too. That is the point of this test.
        self.assertEqual(public, {'register', 'login', 'forgot_password', 'reset_password', 'static'})

    def test_every_other_route_demands_a_login(self):
        checked = 0
        for rule in flask_app.url_map.iter_rules():
            if rule.endpoint in app_module.PUBLIC_ENDPOINTS:
                continue
            path = rule.rule
            for arg in rule.arguments:
                path = path.replace(f'<int:{arg}>', '1')
            for method in rule.methods - {'HEAD', 'OPTIONS'}:
                with self.subTest(f'{method} {path}'):
                    response = self.client.open(path, method=method, json={})
                    self.assertEqual(response.status_code, 401)
                checked += 1
        self.assertGreater(checked, 25, 'expected to check all private routes')

    def test_users_cannot_see_or_change_each_others_data(self):
        token_a, _ = self.signup()
        token_b, _ = self.signup()
        a, b = self.auth(token_a), self.auth(token_b)
        created = {
            'goals': self.client.post('/goals', json={'name': 'Trip', 'target': 500, 'saved': 50}, headers=a),
            'transactions': self.client.post('/transactions', headers=a, json={
                'category': 'Food', 'description': 'Lunch', 'amount': 12.5, 'date': '2026-01-15'}),
            'budgets': self.client.post('/budgets', headers=a, json={
                'item_name': 'Rent', 'amount': 900, 'date': '2026-01-01'}),
            'balance': self.client.post('/balance', headers=a, json={
                'cash_on_hand': 1, 'bank_account_balance': 2, 'savings': 3}),
            'investments': self.client.post('/investments', headers=a, json={
                'name': 'BTC', 'pricePerUnit': 100, 'amount': 2, 'totalPrice': 200}),
        }
        ids = {}
        for name, response in created.items():
            self.assertIn(response.status_code, (200, 201), f'{name}: {response.get_data(as_text=True)}')
            ids[name] = response.get_json()['id']

        # B sees none of it.
        for path in ('/goals', '/transactions', '/budgets', '/balances', '/investments'):
            with self.subTest(f'B lists {path}'):
                self.assertEqual(self.client.get(path, headers=b).get_json(), [])

        # B cannot edit or delete it either: the server answers "not found", as if it did not exist.
        attempts = [
            ('put', f"/goals/{ids['goals']}", {'name': 'Hacked'}),
            ('delete', f"/goals/{ids['goals']}", None),
            ('put', f"/transactions/{ids['transactions']}", {
                'category': 'x', 'description': 'x', 'amount': 1, 'date': '2026-01-01'}),
            ('delete', f"/transactions/{ids['transactions']}", None),
            ('put', f"/budgets/{ids['budgets']}", {'item_name': 'x', 'amount': 1, 'date': '2026-01-01'}),
            ('delete', f"/budgets/{ids['budgets']}", None),
            ('put', f"/balance/{ids['balance']}", {'cash_on_hand': 999}),
            ('delete', f"/balance/{ids['balance']}", None),
            ('put', f"/investments/{ids['investments']}", {'amount': 1, 'totalPrice': 1}),
            ('delete', f"/investments/{ids['investments']}", None),
        ]
        for method, path, payload in attempts:
            with self.subTest(f'B {method.upper()} {path}'):
                response = getattr(self.client, method)(path, headers=b, **({'json': payload} if payload else {}))
                self.assertEqual(response.status_code, 404)

        # And A's data is untouched.
        self.assertEqual(self.client.get('/goals', headers=a).get_json()[0]['name'], 'Trip')
        self.assertEqual(len(self.client.get('/transactions', headers=a).get_json()), 1)
        self.assertEqual(self.client.get('/balances', headers=a).get_json()[0]['cash_on_hand'], 1)


class DataTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        token, user = self.signup()
        self.headers = self.auth(token)
        self.user_id = user['id']

    def test_goal_lifecycle(self):
        created = self.client.post('/goals', json={'name': ' Trip ', 'target': 500.4, 'saved': 50}, headers=self.headers)
        self.assertEqual(created.status_code, 200)
        goal = created.get_json()
        self.assertEqual((goal['name'], goal['target'], goal['saved']), ('Trip', 500, 50))
        updated = self.client.put(f"/goals/{goal['id']}", json={'saved': 120}, headers=self.headers)
        self.assertEqual(updated.get_json()['saved'], 120)
        self.assertEqual(self.client.delete(f"/goals/{goal['id']}", headers=self.headers).status_code, 204)
        self.assertEqual(self.client.get('/goals', headers=self.headers).get_json(), [])

    def test_goal_validation(self):
        bad = {
            'zero target': {'name': 'x', 'target': 0},
            'negative target': {'name': 'x', 'target': -5},
            'text target': {'name': 'x', 'target': 'abc'},
            'boolean target': {'name': 'x', 'target': True},
            'target too large': {'name': 'x', 'target': 3_000_000_000},
            'blank name': {'name': '   ', 'target': 10},
            'name too long': {'name': 'n' * 81, 'target': 10},
            'missing name': {'target': 10},
        }
        for name, payload in bad.items():
            with self.subTest(name):
                self.assertEqual(self.client.post('/goals', json=payload, headers=self.headers).status_code, 400)

    def test_transaction_lifecycle_and_validation(self):
        payload = {'category': 'Food', 'description': 'Lunch', 'amount': 12.5, 'date': '2026-01-15'}
        created = self.client.post('/transactions', json=payload, headers=self.headers)
        self.assertEqual(created.status_code, 201)
        tx_id = created.get_json()['id']
        edited = self.client.put(f'/transactions/{tx_id}', json=dict(payload, amount=20), headers=self.headers)
        self.assertEqual(edited.get_json()['amount'], 20)
        self.assertEqual(self.client.delete(f'/transactions/{tx_id}', headers=self.headers).status_code, 204)

        bad = {
            'impossible date': dict(payload, date='2026-13-45'),
            'wrong date format': dict(payload, date='01/15/2026'),
            'text amount': dict(payload, amount='lots'),
            'negative amount': dict(payload, amount=-1),
            'missing category': {k: v for k, v in payload.items() if k != 'category'},
            'description too long': dict(payload, description='d' * 256),
        }
        for name, body in bad.items():
            with self.subTest(name):
                self.assertEqual(self.client.post('/transactions', json=body, headers=self.headers).status_code, 400)

    def test_budget_balance_and_investment_basics(self):
        budget = self.client.post('/budgets', headers=self.headers, json={
            'item_name': 'Rent', 'amount': 900, 'date': '2026-01-01'})
        self.assertEqual(budget.status_code, 201)
        self.assertEqual(self.client.delete(f"/budgets/{budget.get_json()['id']}", headers=self.headers).status_code, 204)

        balance = self.client.post('/balance', headers=self.headers, json={
            'cash_on_hand': 10, 'bank_account_balance': 20, 'savings': 30})
        self.assertEqual(balance.status_code, 201)
        edited = self.client.put(f"/balance/{balance.get_json()['id']}", json={'savings': 99}, headers=self.headers)
        self.assertEqual((edited.get_json()['savings'], edited.get_json()['cash_on_hand']), (99, 10))

        investment = self.client.post('/investments', headers=self.headers, json={
            'name': 'BTC', 'pricePerUnit': 100, 'amount': 2, 'totalPrice': 200})
        self.assertEqual(investment.status_code, 201)
        self.assertEqual(len(self.client.get('/investments', headers=self.headers).get_json()), 1)

    def add_balance_account(self, cash, bank, savings):
        response = self.client.post('/balance', headers=self.headers, json={
            'cash_on_hand': cash, 'bank_account_balance': bank, 'savings': savings})
        self.assertEqual(response.status_code, 201)

    def test_every_balance_account_comes_back_after_a_refresh(self):
        # The Balance page lets people add several accounts and adds them up. The list used to hold
        # only the first one, so the others vanished on the next page load.
        self.assertEqual(self.client.get('/balance', headers=self.headers).get_json(), [])
        self.add_balance_account(10, 20, 30)
        self.add_balance_account(1, 2, 3)
        for path in ('/balance', '/balances'):
            with self.subTest(path):
                accounts = self.client.get(path, headers=self.headers).get_json()
                self.assertEqual([a['cash_on_hand'] for a in accounts], [10, 1])
        other_token, _ = self.signup()
        self.assertEqual(self.client.get('/balance', headers=self.auth(other_token)).get_json(), [])

    def test_the_ai_summary_adds_up_all_balance_accounts(self):
        self.assertIsNone(self.summary()['balance'])
        self.add_balance_account(10, 20, 30)
        self.add_balance_account(1, 2, 3)
        self.assertEqual(self.summary()['balance'], {
            'cash_on_hand': 11, 'bank_account_balance': 22, 'savings': 33, 'total': 66})

    def summary(self):
        with flask_app.app_context():
            return app_module.build_finance_summary(self.user_id)

    def test_a_body_that_is_not_a_json_object_is_a_clean_400(self):
        response = self.client.post('/goals', data='this is not json', content_type='application/json', headers=self.headers)
        self.assertEqual(response.status_code, 400)

    def test_bodies_over_100_kb_are_refused(self):
        response = self.client.post('/login', data='x' * 200_000, content_type='application/json')
        self.assertEqual(response.status_code, 413)


class PasswordResetTests(ApiTestCase):
    def request_reset(self, email):
        """Ask for a reset link and return the token that would have been emailed."""
        captured, done = [], threading.Event()

        def fake_send(to_email, token):  # replaces the real email sender, so nothing is ever sent
            captured.append(token)
            done.set()

        with mock.patch.object(app_module, 'send_reset_email', fake_send):
            response = self.client.post('/forgot-password', json={'email': email})
            self.assertEqual(response.status_code, 200)
            done.wait(timeout=5)
        return captured[0] if captured else None

    def test_the_answer_does_not_reveal_whether_an_account_exists(self):
        known = self.email()
        self.signup(known)
        with mock.patch.object(app_module, 'send_reset_email', lambda *args: None):
            a = self.client.post('/forgot-password', json={'email': known})
            b = self.client.post('/forgot-password', json={'email': 'nobody-here@test.com'})
        self.assertEqual((a.status_code, a.get_json()), (b.status_code, b.get_json()))

    def test_full_reset_flow(self):
        email = self.email()
        old_session, _ = self.signup(email)
        token = self.request_reset(email)
        self.assertIsNotNone(token, 'a reset token should have been issued')

        new_password = 'my-new-password-9'
        done = self.client.post('/reset-password', json={'token': token, 'password': new_password})
        self.assertEqual(done.status_code, 200)

        self.assertEqual(self.login(email, PASSWORD).status_code, 401)       # old password is dead
        self.assertEqual(self.login(email, new_password).status_code, 200)   # new one works
        reused = self.client.post('/reset-password', json={'token': token, 'password': 'another-password-1'})
        self.assertEqual(reused.status_code, 400)                            # a link works only once
        self.assertEqual(self.client.get('/goals', headers=self.auth(old_session)).status_code, 401)  # logged out everywhere

    def test_bad_reset_attempts_are_refused(self):
        email = self.email()
        self.signup(email)
        token = self.request_reset(email)
        self.assertEqual(self.client.post('/reset-password', json={'token': 'garbage', 'password': PASSWORD}).status_code, 400)
        self.assertEqual(self.client.post('/reset-password', json={'password': PASSWORD}).status_code, 400)
        weak = self.client.post('/reset-password', json={'token': token, 'password': 'short'})
        self.assertEqual(weak.status_code, 400)

    def test_a_reset_token_cannot_be_used_as_a_login_token(self):
        email = self.email()
        self.signup(email)
        token = self.request_reset(email)
        self.assertEqual(self.client.get('/goals', headers=self.auth(token)).status_code, 401)

    def test_reset_requests_are_rate_limited_per_email(self):
        email = self.email()
        with mock.patch.object(app_module, 'send_reset_email', lambda *a: None):
            codes = [self.client.post('/forgot-password', json={'email': email}).status_code for _ in range(4)]
        self.assertEqual(codes, [200, 200, 200, 429])


class CorsTests(ApiTestCase):
    def allow_header(self, origin):
        response = self.client.options('/login', headers={
            'Origin': origin,
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type,authorization',
        })
        return response.headers.get('Access-Control-Allow-Origin')

    def test_your_own_sites_are_allowed(self):
        for origin in ('https://x-penseapp.com', 'https://www.x-penseapp.com', 'https://x-pense.pages.dev',
                       'https://abc123.x-pense.pages.dev', 'http://localhost:5173', 'http://127.0.0.1:3000'):
            with self.subTest(origin):
                self.assertEqual(self.allow_header(origin), origin)

    def test_everyone_else_is_blocked(self):
        for origin in ('https://evil.com', 'https://x-penseapp.com.evil.com', 'http://x-penseapp.com',
                       'https://evilx-penseapp.com', 'https://x-pense.pages.dev.evil.com', 'null'):
            with self.subTest(origin):
                self.assertIsNone(self.allow_header(origin))


class SecurityHeaderTests(ApiTestCase):
    EXPECTED = {
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
        'Cache-Control': 'no-store',
    }

    def assert_has_security_headers(self, response):
        for name, value in self.EXPECTED.items():
            self.assertEqual(response.headers.get(name), value, f'{name} on {response.status_code} response')

    def test_every_kind_of_response_carries_the_headers(self):
        token, _ = self.signup()
        responses = {
            'success': self.client.get('/me', headers=self.auth(token)),
            'refused (401)': self.client.get('/goals'),
            'unknown address (404)': self.client.get('/nope'),
            'wrong method (405)': self.client.delete('/login'),
            'bad input (400)': self.client.post('/register', json={}),
            'too large (413)': self.client.post('/login', data='x' * 200_000, content_type='application/json'),
            'preflight': self.client.options('/login', headers={
                'Origin': 'https://x-penseapp.com', 'Access-Control-Request-Method': 'POST'}),
        }
        for name, response in responses.items():
            with self.subTest(name):
                self.assert_has_security_headers(response)


class DeploymentSafetyTests(unittest.TestCase):
    """Guards against the mistakes that have actually broken (or could break) a deploy."""

    def test_the_postgres_driver_is_installed(self):
        # Production uses PostgreSQL. SQLAlchemy 2.1 started asking for the psycopg3 driver, which we
        # do not install, and the server crashed on startup. No connection is made here.
        import sqlalchemy
        engine = sqlalchemy.create_engine('postgresql://user:password@localhost/db')
        self.assertEqual(engine.dialect.driver, 'psycopg2')

    def test_every_requirement_is_pinned_to_an_exact_version(self):
        path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'requirements.txt')
        with open(path) as handle:
            lines = [line.strip() for line in handle if line.strip() and not line.startswith('#')]
        self.assertGreater(len(lines), 10)
        loose = [line for line in lines if '==' not in line]
        self.assertEqual(loose, [], 'unpinned requirements can silently change on the next deploy')


if __name__ == '__main__':
    unittest.main()
