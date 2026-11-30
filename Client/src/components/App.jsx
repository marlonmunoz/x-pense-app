import React, { useState, useEffect } from 'react';
import { api, getToken, clearToken, setAccountId } from '../config/api'
import { aiCategorizer } from '../services/aiCategorization'
import { dashboardAI } from '../services/dashboardAI'
import { BrowserRouter as Router, Routes, Route, useLocation, useNavigate, Navigate }  from 'react-router-dom';
import AddTransactions from '../components/AddTransactions';
import Balance from '../components/Balance'
import Budget from '../components/Budget'
import Dashboard from '../components/Dashboard'
import Transactions from '../components/Transactions';
import Login from '../components/Login';
import Goals from '../components/Goals';
import Investments from '../components/Investments';
import StartPage from './StartPage';
import Footer from '../components/Footer';
import AiDemo from '../components/AiDemo';
import Sidebar from './Sidebar';
import { Compass } from 'lucide-react';
import '/src/App.css'

// Shown inside the normal layout (sidebar and footer stay) when the address matches no page.
function NotFound({ darkMode }) {
  const navigate = useNavigate();
  return (
    // The outer box can't carry padding (.app-content > * removes it so page boxes line up with the
    // sidebar), so the padding lives on the inner div.
    <div
      className="section-box text-center"
      style={{
        background: darkMode ? '#151a23' : '#ffffff',
        border: `1px solid ${darkMode ? '#4a5568' : '#dee2e6'}`,
        color: darkMode ? '#e2e8f0' : '#2d3748',
      }}
    >
      <div className="p-5">
        <Compass size={48} strokeWidth={1.5} className="mb-3" />
        <h2 className="mb-2">Page not found</h2>
        <p className="mb-4" style={{ opacity: 0.75 }}>
          We could not find a page at this address. It may have moved, or the link may be mistyped.
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/dashboard')}>
          Back to Dashboard
        </button>
      </div>
    </div>
  );
}

function App() {
  // FORMATTING   
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString();
  }

  const parseDate = (dateString) => {
    const date = new Date(dateString);
    date.setMinutes(date.getMinutes() + date.getTimezoneOffset());
    return formatDate(date);
  };

  const [transactions, setTransactions] = useState([]);
  const [balance, setBalance] = useState(0);
  const [budget, setBudget] = useState(0);

  

  const [darkMode, setDarkMode] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [addedInvestments, setAddedInvestments] = useState([]);
  const [totalAmount, setTotalAmount] = useState(0); 

  // BUDGET
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [newBudget, setNewBudget] = useState("")
  const [error, setError] = useState("");
  const [editingIndex, setEditingIndex] = useState(null);
  const [editAmount, setEditAmount] = useState('');
  // const totalBudgetAmount = items.reduce((total, item) => total + item.amount, 0) + (isNaN(budget) ? 0 : budget);
  const totalBudgetAmount = items.reduce((total, item) => total + item.amount, 0);
  // The monthly budget is the "Set Budget" amount (the newest one if there are several). The
  // items under it are parts of it, so adding them on top would count the same money twice.
  // Someone who only added items and never set a main budget gets the sum of those items instead.
  const mainBudgetRow = [...items].reverse().find(item => item.item_name === 'Set Budget' && Number(item.amount) > 0);
  const monthlyBudget = mainBudgetRow
    ? Number(mainBudgetRow.amount)
    : items.filter(item => item.item_name !== 'Set Budget').reduce((total, item) => total + (Number(item.amount) || 0), 0);

  // What was spent in the current calendar month, in total and per category (category names are
  // lower-cased so "Groceries" and "groceries" count together). The server sends dates as UTC
  // midnight, so the same time-zone correction as parseDate is applied, or the 1st of the month
  // could land in the previous one.
  const now = new Date();
  const spentThisMonthByCategory = {};
  let spentThisMonth = 0;
  transactions.forEach((transaction) => {
    const day = new Date(transaction.date);
    day.setMinutes(day.getMinutes() + day.getTimezoneOffset());
    if (day.getFullYear() === now.getFullYear() && day.getMonth() === now.getMonth()) {
      const spent = parseFloat(transaction.amount) || 0;
      const key = (transaction.category || '').trim().toLowerCase();
      spentThisMonth += spent;
      spentThisMonthByCategory[key] = (spentThisMonthByCategory[key] || 0) + spent;
    }
  });

  // BALANCE
  const [cashOnHand, setCashOnHand] = useState(0);
  const [bankAccountBalance , setBankAccountBalance] = useState(0);
  const [savings, setSavings] = useState(0);
  const [total , setTotal] = useState(0);
  const totalBalance = cashOnHand + bankAccountBalance + savings;
  const [balanceId, setBalanceId] = useState(null)
  const [balances, setBalances] = useState([]);
  const [editIndex, setEditIndex] = useState(null);
  const [editBalance, setEditBalance] = useState({cash_on_hand: 0, bank_account_balance: 0, savings:0, total: 0});
  const [balanceError, setBalanceError] = useState(null)
  
  // Goals State ======>>>>>>
  const [goalAmount, setGoalAmount] = useState(0); // This is an example amount
  const [currentAmount, setCurrentAmount] = useState(0); // This is an example of current amount
  const [inputAmount, setInputAmount] = useState('');
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalAmount, setNewGoalAmount] = useState('');
  const [progPercentage, setProgPercentage] = useState(0);
  const [goals, setGoals] = useState([]);
  const [goalsProgress, setGoalsProgress] = useState(goals.map(goal => ({
          ...goal,
          progress: (goal.saved / goal.target) * 100
        })));
  const [inputAmounts, setInputAmounts] = useState({});

        // Edit Existing Goal Name
  const [editingGoalId, setEditingGoalId] = useState(null);
  const [editedGoalName, setEditedGoalName] = useState('');

  //TRANSACTION
  const [editTransaction, setEditTransaction] = useState({ category:'', date:'', text:'', amount:'' });
  const [reminderDate, setReminderDate] = useState('');
  const [successMessage, setSuccessMessage] = useState('')

  // INVESTMENTS
  const [investments, setInvestments] = useState([]);
  const [amounts, setAmounts] = useState([]);  
  const [marketCaps, setMarketCaps] = useState({})

  //ADD TRANSACTIONS
  const [category, setCategory] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('')

  // DASHBOARD
  


  // LOGIN ==========>>>>>>
  // `user` is the signed-in account (null = signed out). `authChecked` stays false until
  // we've asked the server whether the saved token is still valid, so the page doesn't
  // flash the login screen at someone who is already signed in.
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setAuthChecked(true);
      return;
    }
    api.get('/me')
      .then((response) => startSession(response.data))
      .catch(() => clearToken())
      .finally(() => setAuthChecked(true));
  }, []);

  // Runs for every sign-in (fresh login or an already-saved one). The account id has to be
  // saved BEFORE the services reload, because it decides which saved data they read.
  const startSession = (account) => {
    setAccountId(account.id);
    // Older versions kept this data under one shared name for everyone on the browser.
    // Nobody can tell whose it was, so it is removed instead of handed to whoever logs in.
    ['ai_transaction_corrections', 'dashboardAI_preferences', 'dashboardAI_patterns',
      'smart_update_history', 'smart_update_patterns'].forEach((name) => localStorage.removeItem(name));
    aiCategorizer.reload();
    dashboardAI.reload();
    setUser(account);
  };

  // LOGOUT ==========>>>>>>
  // A full page load wipes every piece of in-memory data, so the next person to sign in
  // on this browser can never see the previous person's numbers.
  const handleLogout = () => {
    clearToken();
    window.location.assign('/login');
  };

  // The API client fires this event when the server rejects our token (e.g. it expired).
  useEffect(() => {
    window.addEventListener('xpense:logged-out', handleLogout);
    return () => window.removeEventListener('xpense:logged-out', handleLogout);
  }, []);

  useEffect(() => {
    const total = transactions.reduce((total, transaction) => total + parseFloat(transaction.amount), 0)
    setTotalAmount(total);
  }, [transactions])


  // Dark-Light MODE ======>>>>>>
  // const toggleDarkMode = () => {
  //   setDarkMode(!darkMode);
  //   if (!darkMode) {
  //     document.body.classList.add('dark-mode');
  //     document.body.classList.remove('light-mode');
  //   } else {
  //     document.body.classList.add('light-mode');
  //     document.body.classList.remove('dark-mode');
  //   }
  // };

  useEffect(() => {
    if (darkMode) {
      document.body.classList.add('dark-mode');
      document.body.classList.remove('light-mode');
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.body.classList.add('light-mode');
      document.body.classList.remove('dark-mode');
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(!darkMode)
  }

  // Validation ======>>>>>>
  const [validated, setValidated] = useState(false);

  const handleAddInvestment = (investment) => {
    setAddedInvestments([...addedInvestments, investment]);
    console.log('Added investment:', investment);
  }
  
  const formatAmount = (amount) => {
    return parseFloat(amount).toLocaleString();
  };

  const handleRemoveInvestment = (index) => {
    if (!addedInvestments || !addedInvestments[index]) {
        console.error('Investment not found');
        return;
    }

    const investmentId = addedInvestments[index].id; // Assuming each investment has an 'id' property

    api.delete(`/investments/${investmentId}`)
        .then(response => {
            if (response.status === 204) {
                const newInvestments = addedInvestments.filter((_, i) => i !== index);
                setAddedInvestments(newInvestments);
            } else {
                console.error('Failed to delete the investment');
            }
        })
        .catch(error => {
            console.error('Error:', error);
        });
  }

  return (
    <Router>
      <AppContent 
        darkMode={darkMode}
        toggleDarkMode={toggleDarkMode}
        user={user}
        authChecked={authChecked}
        onAuthenticated={startSession}
        onLogout={handleLogout}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        transactions={transactions}
        setTransactions={setTransactions}
        balance={balance}
        setBalance={setBalance}
        budget={budget}
        setBudget={setBudget}
        addedInvestments={addedInvestments}
        setAddedInvestments={setAddedInvestments}
        totalAmount={totalAmount}
        setTotalAmount={setTotalAmount}
        items={items}
        setItems={setItems}
        name={name}
        setName={setName}
        amount={amount}
        setAmount={setAmount}
        newBudget={newBudget}
        setNewBudget={setNewBudget}
        error={error}
        setError={setError}
        editingIndex={editingIndex}
        setEditingIndex={setEditingIndex}
        editAmount={editAmount}
        setEditAmount={setEditAmount}
        totalBudgetAmount={totalBudgetAmount}
        monthlyBudget={monthlyBudget}
        spentThisMonth={spentThisMonth}
        spentThisMonthByCategory={spentThisMonthByCategory}
        cashOnHand={cashOnHand}
        setCashOnHand={setCashOnHand}
        bankAccountBalance={bankAccountBalance}
        setBankAccountBalance={setBankAccountBalance}
        savings={savings}
        setSavings={setSavings}
        total={total}
        setTotal={setTotal}
        totalBalance={totalBalance}
        balanceId={balanceId}
        setBalanceId={setBalanceId}
        balances={balances}
        setBalances={setBalances}
        editIndex={editIndex}
        setEditIndex={setEditIndex}
        editBalance={editBalance}
        setEditBalance={setEditBalance}
        balanceError={balanceError}
        setBalanceError={setBalanceError}
        goalAmount={goalAmount}
        setGoalAmount={setGoalAmount}
        currentAmount={currentAmount}
        setCurrentAmount={setCurrentAmount}
        inputAmount={inputAmount}
        setInputAmount={setInputAmount}
        newGoalName={newGoalName}
        setNewGoalName={setNewGoalName}
        newGoalAmount={newGoalAmount}
        setNewGoalAmount={setNewGoalAmount}
        progPercentage={progPercentage}
        setProgPercentage={setProgPercentage}
        goals={goals}
        setGoals={setGoals}
        goalsProgress={goalsProgress}
        setGoalsProgress={setGoalsProgress}
        inputAmounts={inputAmounts}
        setInputAmounts={setInputAmounts}
        editingGoalId={editingGoalId}
        setEditingGoalId={setEditingGoalId}
        editedGoalName={editedGoalName}
        setEditedGoalName={setEditedGoalName}
        editTransaction={editTransaction}
        setEditTransaction={setEditTransaction}
        reminderDate={reminderDate}
        setReminderDate={setReminderDate}
        successMessage={successMessage}
        setSuccessMessage={setSuccessMessage}
        investments={investments}
        setInvestments={setInvestments}
        amounts={amounts}
        setAmounts={setAmounts}
        marketCaps={marketCaps}
        setMarketCaps={setMarketCaps}
        category={category}
        setCategory={setCategory}
        date={date}
        setDate={setDate}
        description={description}
        setDescription={setDescription}
        validated={validated}
        setValidated={setValidated}
        formatCurrency={formatCurrency}
        formatDate={formatDate}
        parseDate={parseDate}
        formatAmount={formatAmount}
        handleAddInvestment={handleAddInvestment}
        handleRemoveInvestment={handleRemoveInvestment}
      />
    </Router>
  )
}

function AppContent(props) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    darkMode, toggleDarkMode, user, authChecked, onAuthenticated, onLogout,
    sidebarOpen, setSidebarOpen, transactions, setTransactions, balance, setBalance,
    budget, setBudget, addedInvestments, setAddedInvestments, totalAmount, setTotalAmount,
    items, setItems, name, setName, amount, setAmount, newBudget, setNewBudget,
    error, setError, editingIndex, setEditingIndex, editAmount, setEditAmount,
    totalBudgetAmount, monthlyBudget, spentThisMonth, spentThisMonthByCategory, cashOnHand, setCashOnHand, bankAccountBalance, setBankAccountBalance,
    savings, setSavings, total, setTotal, totalBalance, balanceId, setBalanceId,
    balances, setBalances, editIndex, setEditIndex, editBalance, setEditBalance,
    balanceError, setBalanceError, goalAmount, setGoalAmount, currentAmount, setCurrentAmount,
    inputAmount, setInputAmount, newGoalName, setNewGoalName, newGoalAmount, setNewGoalAmount,
    progPercentage, setProgPercentage, goals, setGoals, goalsProgress, setGoalsProgress,
    inputAmounts, setInputAmounts, editingGoalId, setEditingGoalId, editedGoalName, setEditedGoalName,
    editTransaction, setEditTransaction, reminderDate, setReminderDate, successMessage, setSuccessMessage,
    investments, setInvestments, amounts, setAmounts, marketCaps, setMarketCaps,
    category, setCategory, date, setDate, description, setDescription,
    validated, setValidated, formatCurrency, formatDate, parseDate, formatAmount,
    handleAddInvestment, handleRemoveInvestment
  } = props;

  // Wait until we know whether the saved token is valid.
  if (!authChecked) {
    return (
      <div id="root" className={`${darkMode ? 'dark-mode' : 'light-mode'}`}>
        <div style={{ minHeight: '100vh' }} className="d-flex align-items-center justify-content-center">
          Loading...
        </div>
      </div>
    );
  }

  // The start page and the account screens are the only public pages; everything else needs an account.
  const isAuthPage = location.pathname === '/login' || location.pathname === '/reset-password';
  const isPublicPage = location.pathname === '/' || isAuthPage;
  if (!user && !isPublicPage) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div id="root" className={`${darkMode ? 'dark-mode' : 'light-mode'}`}>
      {location.pathname === '/' ? (
        <div style={{height: '100vh', width: '100%'}}>
          <Routes>
            <Route path='/' element={<StartPage />} />
          </Routes>
        </div>
      ) : isAuthPage ? (
        user && location.pathname === '/login' ? (
          <Navigate to="/dashboard" replace />
        ) : (
          <Login
            darkMode={darkMode}
            toggleDarkMode={toggleDarkMode}
            onAuthenticated={(account) => {
              onAuthenticated(account);
              navigate('/dashboard');
            }}
          />
        )
      ) : (
        <div className="d-flex" style={{minHeight: '100vh'}}>
          <Sidebar
            darkMode={darkMode}
            toggleDarkMode={toggleDarkMode}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
            user={user}
            onLogout={onLogout}
          />
          
          {/* Main Content Area */}
          {/* Desktop: no top/bottom padding, so the first box and the footer line up with the sidebar.
              (p-4 is !important in Bootstrap 4, so it is only used on phones, where it is unchanged.) */}
          <div
            className={`app-main flex-grow-1${window.innerWidth < 768 ? ' p-4' : ''}`}
            style={window.innerWidth < 768 ? { paddingTop: '76px' } : { padding: '0 1.5rem' }}
          >
            <div className="app-content">
            <Routes>
              <Route path='/' element={<Navigate to='/dashboard' replace />} />
              <Route path='/dashboard' element={<Dashboard 
                transactions={transactions} 
                balance={totalBalance} 
                budget={budget} 
                investments={investments}
                totalAmount={totalAmount} 
                darkMode={darkMode} 
                formatAmount={formatAmount} 
                addedInvestments={addedInvestments} 
                goals={goals} 
                setGoals={setGoals}
                formatCurrency={formatCurrency}
                formatDate={formatDate}
                handleRemoveInvestment={handleRemoveInvestment}
                goalsProgress={goalsProgress} setGoalsProgress={setGoalsProgress}
                totalBudgetAmount={totalBudgetAmount}
                monthlyBudget={monthlyBudget}
                spentThisMonth={spentThisMonth}
                cashOnHand={cashOnHand}
                bankAccountBalance={bankAccountBalance}
                savings={savings}
                parseDate={parseDate}
                setItems={setItems}
                setBalances={setBalances}
                setCashOnHand={setCashOnHand}
                setBankAccountBalance={setBankAccountBalance}
                setSavings={setSavings}
                setTransactions={setTransactions}
                setAddedInvestments={setAddedInvestments} 
                setInvestments={setInvestments}
                setAmounts={setAmounts}
              />} />
              <Route path='/budget' element={<Budget 
                balance={balance} 
                budget={budget} setBudget={setBudget} 
                darkMode={darkMode} 
                validated={validated} setValidated={setValidated} 
                formatCurrency={formatCurrency}
                items={items} setItems={setItems}
                name={name} setName={setName}
                amount={amount} setAmount={setAmount}
                newBudget={newBudget} setNewBudget={setNewBudget}
                error={error} setError={setError}
                editingIndex={editingIndex} setEditingIndex={setEditingIndex}
                editAmount={editAmount} setEditAmount={setEditAmount}
                date={date} setDate={setDate}
                totalBudgetAmount={totalBudgetAmount}
                monthlyBudget={monthlyBudget}
                setTransactions={setTransactions}
                spentThisMonth={spentThisMonth}
                spentThisMonthByCategory={spentThisMonthByCategory}
                parseDate={parseDate}
              />} />
              <Route path='/balance' element={<Balance 
                balance={balance} setBalance={setBalance}  
                transactions={transactions} 
                budget={budget} 
                darkMode={darkMode} 
                validated={validated} setValidated={setValidated} 
                cashOnHand={cashOnHand} setCashOnHand={setCashOnHand}
                bankAccountBalance={bankAccountBalance} setBankAccountBalance={setBankAccountBalance}
                savings={savings} setSavings={setSavings}
                total={total} 
                setTotal={setTotal}
                formatCurrency={formatCurrency}
                balanceId={balanceId} setBalanceId={setBalanceId}
                balances={balances} setBalances={setBalances}
                editIndex={editIndex} setEditIndex={setEditIndex}
                editBalance={editBalance} setEditBalance={setEditBalance}
                balanceError={balanceError} setBalanceError={setBalanceError}
              />} />
              <Route path='/transactions' element={<Transactions 
                transactions={transactions} setTransactions={setTransactions} 
                darkMode={darkMode} 
                validated={validated} setValidated={setValidated}
                formatCurrency={formatCurrency}
                totalAmount={totalAmount} setTotalAmount={setTotalAmount}
                editIndex={editIndex} setEditIndex={setEditIndex}
                editTransaction={editTransaction} setEditTransaction={setEditTransaction}
                reminderDate={reminderDate} setReminderDate={setReminderDate}
                successMessage={successMessage} setSuccessMessage={setSuccessMessage}
                parseDate={parseDate}
              />} />
              <Route path='/add' element={<AddTransactions 
                darkMode={darkMode} 
                validated={validated} setValidated={setValidated}
                amount={amount} setAmount={setAmount}
                category={category} setCategory={setCategory}
                date={date} setDate={setDate}
                description={description} setDescription={setDescription}
              />} />
              <Route path='/goals' element={<Goals 
                goalAmount={goalAmount} setGoalAmount={setGoalAmount} 
                currentAmount={currentAmount} setCurrentAmount={setCurrentAmount} 
                newGoalName={newGoalName} setNewGoalName={setNewGoalName}
                newGoalAmount={newGoalAmount} setNewGoalAmount={setNewGoalAmount}
                progPercentage={progPercentage} setProgPercentage={setProgPercentage} 
                goals={goals} setGoals={setGoals}
                validated={validated} setValidated={setValidated}
                inputAmounts={inputAmounts} setInputAmounts={setInputAmounts}
                editingGoalId={editingGoalId} setEditingGoalId={setEditingGoalId}
                editedGoalName={editedGoalName} setEditedGoalName={setEditedGoalName}
                formatCurrency={formatCurrency}
                darkMode={darkMode}
              />} />
              <Route path='/investments' element={<Investments 
                formatAmount={formatAmount} 
                formatCurrency={formatCurrency}
                darkMode={darkMode} 
                onAddInvestment={(newInvestment) => {
                  const existingInvestmentIndex = addedInvestments.findIndex(inv => inv.id === newInvestment.id);
                  if (existingInvestmentIndex !== -1) {
                    const updatedInvestments = [...addedInvestments];
                    updatedInvestments[existingInvestmentIndex] = {
                      ...updatedInvestments[existingInvestmentIndex],
                      amount: updatedInvestments[existingInvestmentIndex].amount + newInvestment.amount,
                      totalPrice: updatedInvestments[existingInvestmentIndex].totalPrice + newInvestment.totalPrice,
                    };
                    setAddedInvestments(updatedInvestments);
                  } else {
                    setAddedInvestments([...addedInvestments, newInvestment]);
                  }
                }}
                validated={validated} setValidated={setValidated} 
                investments={investments} setInvestments={setInvestments}
                amounts={amounts} setAmounts={setAmounts}
                marketCaps={marketCaps} setMarketCaps={setMarketCaps}
                addedInvestments={addedInvestments} setAddedInvestments={setAddedInvestments}
              />} />
              <Route path='/ai-demo' element={<AiDemo darkMode={darkMode} />} />
              <Route path='*' element={<NotFound darkMode={darkMode} />} />
            </Routes>
            </div>
            <Footer />
          </div>
        </div>
      )}
    </div>
  )
}

export default App
