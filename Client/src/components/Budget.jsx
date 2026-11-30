import { api } from "../config/api";
import React, { useState, useEffect } from "react";
import { TRANSACTION_CATEGORIES } from '../services/aiCategorization';
import { BarChart3, CheckCircle2, ClipboardList, DollarSign, FileText, Lightbulb, Pencil, Pin, Plus, RotateCcw, Save, Settings, Target, Trash2, TriangleAlert, Wallet, X, XCircle } from 'lucide-react';

// The main monthly amount is stored as a budget row with this name.
const MAIN_BUDGET_NAME = 'Set Budget';

function Budget({ darkMode, budget, setBudget, validated, setValidated, formatCurrency,items, setItems, name, setName, amount, setAmount, newBudget, setNewBudget, error, setError, editingIndex, setEditingIndex, editAmount, setEditAmount, monthlyBudget = 0, setTransactions, spentThisMonth = 0, spentThisMonthByCategory = {}, parseDate }) {

    const formatDate = (date) => {
        if (!date) return '';
        const d = new Date(date);
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const year = d.getFullYear();
        return `${month}-${day}-${year}`;
    };

    // The server wants a date on every budget row. A monthly budget does not use one, so today's is sent.
    const todayIso = () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState('');
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    // Suggestions for the limit's category: the standard ones plus the ones this person has used.
    const [categoryNames, setCategoryNames] = useState(TRANSACTION_CATEGORIES);

    useEffect(() => {
        fetchBudgets();
        // The page compares each limit with this month's X-penses, so make sure they are loaded
        // (they are only there already if another page was opened first).
        api.get('/transactions')
            .then(response => setTransactions(response.data))
            .catch(error => console.error('Error fetching transactions:', error));
        api.get('/categories')
            .then(({ data }) => { if (Array.isArray(data.categories)) setCategoryNames(data.categories); })
            .catch(() => {}); // keep the standard list if the server can't be reached
    }, []);

    // Clear messages after 3 seconds
    useEffect(() => {
        if (success) {
            const timer = setTimeout(() => setSuccess(''), 3000);
            return () => clearTimeout(timer);
        }
    }, [success]);

    useEffect(() => {
        if (error) {
            const timer = setTimeout(() => setError(''), 5000);
            return () => clearTimeout(timer);
        }
    }, [error]);

    const showSuccess = (message) => {
        setSuccess(message);
        setError('');
    };

    const showError = (message) => {
        setError(message);
        setSuccess('');
    };


    const fetchBudgets = async () => {
        try {
            setLoading(true);
            console.log('BUDGET COMPONENT');
            console.log('Fetching budgets...');
            const response = await api.get('/budgets');
            const adjustedBudgets = response.data.map(budget => ({
                ...budget,
                date: formatDate(parseDate(budget.date))
            }));
            console.log('Adjusted budgets:', adjustedBudgets);
            setItems(adjustedBudgets);
        } catch (error) {
            console.error('Error fetching budgets:', error);
            showError('Failed to load budgets. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    // A spending limit for one category, for example "Groceries $300 a month". It is part of the
    // monthly budget, not extra money on top of it.
    const addItem = async () => {
        const limitName = (name || '').trim();
        if (!limitName || !amount) {
            showError('Please fill in both the category and the monthly limit');
            return;
        }

        if (isNaN(amount) || parseFloat(amount) <= 0) {
            showError('Please enter a valid positive amount');
            return;
        }

        if (limitName === MAIN_BUDGET_NAME) {
            showError('That name is used for your monthly budget. Pick a category instead');
            return;
        }

        if (items.some(item => item.item_name.trim().toLowerCase() === limitName.toLowerCase())) {
            showError(`You already have a limit for "${limitName}". Edit it in the table instead`);
            return;
        }

        const newBudgetItem = {
            item_name: limitName,
            amount: parseFloat(amount),
            date: todayIso()
        };

        try {
            setLoading(true);
            const response = await api.post('/budgets', newBudgetItem);
            setItems([...items, { ...response.data, date: formatDate(parseDate(response.data.date)) }]);
            setName('');
            setAmount('');
            showSuccess(`Added a limit of ${formatCurrency(newBudgetItem.amount)} for "${limitName}"!`);
        } catch (error) {
            console.error('Error adding budget:', error);
            showError('Failed to add the limit. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const editBudget = (index) => {
        setEditingIndex(index);
        setEditAmount(items[index].amount);
    };

    const saveBudget = async (index) => {
        if (!editAmount || isNaN(editAmount) || parseFloat(editAmount) <= 0) {
            showError('Please enter a valid positive amount');
            return;
        }

        const updatedBudget = {
            item_name: items[index].item_name,
            amount: parseFloat(editAmount),
            date: todayIso()
        };

        try {
            setLoading(true);
            await api.put(`/budgets/${items[index].id}`, updatedBudget);
            const updatedItems = items.map((item, i) => 
                i === index ? { ...item, ...updatedBudget, date: formatDate(updatedBudget.date) } : item
            );
            setItems(updatedItems);
            showSuccess(`Successfully updated "${items[index].item_name}"!`);
            setEditingIndex(null);
        } catch (error) {
            console.error('Error saving budget:', error);
            showError('Failed to save budget changes. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const cancelEdit = () => {
        setEditingIndex(null);
        setEditAmount('');
        showSuccess('Edit cancelled');
    };

    // There is one monthly budget. Pressing the button again changes that amount instead of adding
    // another row (each extra row used to be added to the total). Older copies from before this
    // fix are removed, because the newest one is the amount that counts.
    const handleSetBudget = async () => {
        if (!newBudget) {
            showError('Please enter your monthly budget amount');
            setValidated(false);
            return;
        }

        if (isNaN(newBudget) || parseFloat(newBudget) <= 0) {
            showError('Please enter a valid positive budget amount');
            setValidated(false);
            return;
        }

        const newBudgetData = {
            item_name: MAIN_BUDGET_NAME,
            amount: parseFloat(newBudget),
            date: todayIso()
        };

        try {
            setLoading(true);
            const mainRows = items.filter(item => item.item_name === MAIN_BUDGET_NAME);
            const current = mainRows[mainRows.length - 1];
            const older = mainRows.slice(0, -1);
            let savedRow;
            if (current) {
                const response = await api.put(`/budgets/${current.id}`, newBudgetData);
                savedRow = { ...response.data, date: formatDate(parseDate(response.data.date)) };
                await Promise.all(older.map(row => api.delete(`/budgets/${row.id}`)));
            } else {
                const response = await api.post('/budgets', newBudgetData);
                savedRow = { ...response.data, date: formatDate(parseDate(response.data.date)) };
            }
            const olderIds = new Set(older.map(row => row.id));
            setItems(current
                ? items.filter(item => !olderIds.has(item.id)).map(item => (item.id === current.id ? savedRow : item))
                : [...items, savedRow]);
            setBudget(newBudget);
            setValidated(true);
            showSuccess(`Your monthly budget is now ${formatCurrency(newBudget)}!`);
        } catch (error) {
            console.error('Error setting the monthly budget:', error);
            showError('Failed to set the monthly budget. Please try again.');
            setValidated(false);
        } finally {
            setLoading(false);
        }
    };

    // Removes the monthly budget. Your category limits stay.
    const resetBudget = async () => {
        const mainRows = items.filter(item => item.item_name === MAIN_BUDGET_NAME);
        if (mainRows.length === 0) {
            showError('There is no monthly budget to reset');
            return;
        }
        try {
            setLoading(true);
            await Promise.all(mainRows.map(row => api.delete(`/budgets/${row.id}`)));
            setItems(items.filter(item => item.item_name !== MAIN_BUDGET_NAME));
            setNewBudget('');
            setBudget(0);
            setValidated(false);
            showSuccess('Your monthly budget has been removed!');
        } catch (error) {
            console.error('Error resetting the monthly budget:', error);
            showError('Failed to reset the monthly budget. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    // ---- What the table shows ----
    // Each row keeps its place in `items` (the edit and delete buttons work with that position),
    // but the monthly budget is listed first, then the category limits.
    const mainRows = items.filter(item => item.item_name === MAIN_BUDGET_NAME);
    const currentMainId = mainRows.length ? mainRows[mainRows.length - 1].id : null;
    const hasMainBudget = mainRows.some(item => Number(item.amount) > 0);
    const limitsTotal = items
        .filter(item => item.item_name !== MAIN_BUDGET_NAME)
        .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    // The real monthly budget first, then the limits, then any unused older duplicates.
    const rowRank = (item) => {
        if (item.item_name !== MAIN_BUDGET_NAME) return 1;
        return item.id === currentMainId ? 0 : 2;
    };
    const tableRows = items
        .map((item, index) => ({ item, index }))
        .sort((a, b) => rowRank(a.item) - rowRank(b.item));
    const leftThisMonth = monthlyBudget - spentThisMonth;

    // How much was spent this month against one row, and the bar that shows it.
    const spentFor = (item) => {
        if (item.item_name === MAIN_BUDGET_NAME) return item.id === currentMainId ? spentThisMonth : null;
        return spentThisMonthByCategory[item.item_name.trim().toLowerCase()] || 0;
    };
    const barColor = (percent) => (percent > 100 ? '#e53e3e' : percent >= 75 ? '#f59e0b' : '#38a169');

    const renderSpent = (item) => {
        const spent = spentFor(item);
        if (spent === null) {
            return <span className="date-display">Not used. Delete it, or press Update Budget to tidy up.</span>;
        }
        const limit = Number(item.amount) || 0;
        const percent = limit > 0 ? (spent / limit) * 100 : 0;
        const color = barColor(percent);
        return (
            <div style={{ minWidth: '160px' }}>
                <span className="amount-display" style={{ color }}>{formatCurrency(spent)}</span>
                <small className="date-display"> of {formatCurrency(limit)} ({Math.round(percent)}%)</small>
                <div style={{ height: '6px', borderRadius: '6px', marginTop: '6px', background: darkMode ? '#4a5568' : '#e2e8f0', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min(percent, 100)}%`, height: '100%', background: color, transition: 'width 0.6s ease' }} />
                </div>
                {percent > 100 && (
                    <small style={{ color: '#e53e3e', fontWeight: 600 }}>Over by {formatCurrency(spent - limit)}</small>
                )}
            </div>
        );
    };

    const deleteItem = async (index) => {
        if (deleteConfirm === index) {
            try {
                setLoading(true);
                await api.delete(`/budgets/${items[index].id}`);
                const updatedItems = items.filter((_, i) => i !== index);
                setItems(updatedItems);
                showSuccess(`Successfully deleted "${items[index].item_name}"!`);
                setDeleteConfirm(null);
            } catch(error) {
                console.log('Error deleting budget:', error);
                showError('Failed to delete budget item. Please try again.');
            } finally {
                setLoading(false);
            }
        } else {
            setDeleteConfirm(index);
            setTimeout(() => setDeleteConfirm(null), 3000); // Auto-cancel after 3 seconds
        }
    };

    return (
        <div className="budget-container">
            <style>{`
                .budget-container {
                    max-width: 1200px;
                    margin: 0 auto;
                    padding: 20px;
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                }

                .budget-header {
                    text-align: center;
                    margin-bottom: 30px;
                    padding: 30px;
                    border-radius: 20px;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
                }

                .budget-header h5 {
                    font-size: 1.8rem;
                    margin: 0 0 10px 0;
                    text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.3);
                }

                .budget-subtitle {
                    font-size: 1.1rem;
                    opacity: 0.9;
                    margin: 0;
                }

                .budget-section {
                    background: ${darkMode ? 'linear-gradient(135deg, #2c3e50 0%, #34495e 100%)' : 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)'};
                    border-radius: 20px;
                    padding: 40px;
                    margin-bottom: 30px;
                    box-shadow: 0 15px 35px rgba(0, 0, 0, 0.1);
                    border: ${darkMode ? '2px solid #4a5568' : '2px solid #e2e8f0'};
                    transition: all 0.3s ease;
                }

                .budget-section:hover {
                    transform: translateY(-5px);
                    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15);
                }

                .budget-title {
                    color: ${darkMode ? '#e2e8f0' : '#2d3748'};
                    font-size: 1.2em;
                    font-weight: 700;
                    margin-bottom: 30px;
                    text-align: center;
                }

                .input-group {
                    display: flex;
                    gap: 15px;
                    align-items: center;
                    flex-wrap: wrap;
                    justify-content: center;
                }

                .enhanced-input {
                    flex: 1;
                    min-width: 150px;
                    padding: 15px 20px;
                    border: 2px solid ${darkMode ? '#4a5568' : '#e2e8f0'};
                    border-radius: 12px;
                    font-size: 1rem;
                    background: ${darkMode ? '#2d3748' : '#ffffff'};
                    color: ${darkMode ? '#e2e8f0' : '#2d3748'};
                    transition: all 0.3s ease;
                    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
                }

                .enhanced-input:focus {
                    outline: none;
                    border-color: #667eea;
                    box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.3);
                    transform: translateY(-2px);
                }

                .enhanced-input::placeholder {
                    color: ${darkMode ? '#a0aec0' : '#718096'};
                    font-weight: 500;
                }

                /* Date input styling for dark mode */
                input[type="date"].enhanced-input {
                    color-scheme: ${darkMode ? 'dark' : 'light'};
                    position: relative;
                    cursor: pointer;
                }

                input[type="date"].enhanced-input::-webkit-calendar-picker-indicator {
                    cursor: pointer;
                    ${darkMode ? `
                        filter: invert(1);
                        opacity: 0.8;
                    ` : ''}
                }

                /* For Firefox */
                input[type="date"].enhanced-input::-moz-calendar-picker-indicator {
                    cursor: pointer;
                    ${darkMode ? `
                        filter: invert(1);
                        opacity: 0.8;
                    ` : ''}
                }

                /* Additional styling for better visibility in dark mode */
                ${darkMode ? `
                input[type="date"].enhanced-input::-webkit-inner-spin-button,
                input[type="date"].enhanced-input::-webkit-outer-spin-button {
                    -webkit-appearance: none;
                    margin: 0;
                }
                
                input[type="date"].enhanced-input::-webkit-datetime-edit {
                    color: #e2e8f0 !important;
                }
                
                input[type="date"].enhanced-input::-webkit-datetime-edit-fields-wrapper {
                    background: transparent !important;
                }
                
                input[type="date"].enhanced-input::-webkit-datetime-edit-text {
                    color: #e2e8f0 !important;
                }
                
                input[type="date"].enhanced-input::-webkit-datetime-edit-year-field,
                input[type="date"].enhanced-input::-webkit-datetime-edit-month-field,
                input[type="date"].enhanced-input::-webkit-datetime-edit-day-field {
                    color: #e2e8f0 !important;
                }
                ` : ''}

                .enhanced-input.is-valid {
                    border-color: #38a169;
                    box-shadow: 0 0 0 3px rgba(56, 161, 105, 0.3);
                }

                .enhanced-input.is-invalid {
                    border-color: #e53e3e;
                    box-shadow: 0 0 0 3px rgba(229, 62, 62, 0.3);
                }

                .btn-enhanced {
                    padding: 12px 20px;
                    border: none;
                    border-radius: 12px;
                    font-weight: 600;
                    font-size: 0.95rem;
                    cursor: pointer;
                    transition: all 0.3s ease;
                    margin: 0 5px;
                    box-shadow: 0 4px 15px rgba(0, 0, 0, 0.1);
                    position: relative;
                    overflow: hidden;
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    white-space: nowrap;
                    min-width: auto;
                }

                .btn-primary-enhanced {
                    background: linear-gradient(135deg, #38a169 0%, #2f855a 100%);
                    color: white;
                    box-shadow: 0 4px 15px rgba(56, 161, 105, 0.4);
                }

                .btn-primary-enhanced:hover:not(.btn-disabled) {
                    transform: translateY(-3px);
                    box-shadow: 0 8px 25px rgba(56, 161, 105, 0.6);
                }

                .btn-warning-enhanced {
                    background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
                    color: white;
                    box-shadow: 0 4px 15px rgba(245, 158, 11, 0.4);
                }

                .btn-warning-enhanced:hover:not(.btn-disabled) {
                    transform: translateY(-3px);
                    box-shadow: 0 8px 25px rgba(245, 158, 11, 0.6);
                }

                .btn-success-enhanced {
                    background: linear-gradient(135deg, #4299e1 0%, #3182ce 100%);
                    color: white;
                    box-shadow: 0 4px 15px rgba(66, 153, 225, 0.4);
                }

                .btn-success-enhanced:hover:not(.btn-disabled) {
                    transform: translateY(-3px);
                    box-shadow: 0 8px 25px rgba(66, 153, 225, 0.6);
                }

                .btn-danger-enhanced {
                    background: linear-gradient(135deg, #f56565 0%, #e53e3e 100%);
                    color: white;
                    box-shadow: 0 4px 15px rgba(245, 101, 101, 0.4);
                }

                .btn-danger-enhanced:hover:not(.btn-disabled) {
                    transform: translateY(-3px);
                    box-shadow: 0 8px 25px rgba(245, 101, 101, 0.6);
                }

                .btn-secondary-enhanced {
                    background: linear-gradient(135deg, #a0aec0 0%, #718096 100%);
                    color: white;
                    box-shadow: 0 4px 15px rgba(160, 174, 192, 0.4);
                }

                .btn-secondary-enhanced:hover:not(.btn-disabled) {
                    transform: translateY(-3px);
                    box-shadow: 0 8px 25px rgba(160, 174, 192, 0.6);
                }

                .btn-disabled {
                    opacity: 0.7;
                    cursor: not-allowed;
                }

                .alert-success {
                    background: linear-gradient(135deg, #38a169 0%, #2f855a 100%);
                    color: white;
                    padding: 15px 20px;
                    border-radius: 12px;  
                    margin-bottom: 20px;
                    font-weight: 600;
                    text-align: center;
                    box-shadow: 0 4px 15px rgba(56, 161, 105, 0.4);
                    animation: slideIn 0.5s ease;
                }

                .alert-danger {
                    background: linear-gradient(135deg, #f56565 0%, #e53e3e 100%);
                    color: white;
                    padding: 15px 20px;
                    border-radius: 12px;
                    margin-bottom: 20px;
                    font-weight: 600;
                    text-align: center;
                    box-shadow: 0 4px 15px rgba(245, 101, 101, 0.4);
                    animation: slideIn 0.5s ease;
                }

                .table-enhanced {
                    background: ${darkMode ? '#2d3748' : '#ffffff'};
                    border-radius: 20px;
                    overflow-x: auto;
                    overflow-y: hidden;
                    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
                    border: ${darkMode ? '2px solid #4a5568' : '2px solid #e2e8f0'};
                }

                .table-enhanced thead th {
                    background: ${darkMode ? '#4a5568' : '#667eea'};
                    color: white;
                    font-weight: 700;
                    padding: 18px 15px;
                    border: none;
                    text-transform: uppercase;
                    letter-spacing: 0.8px;
                    font-size: 0.9rem;
                    border-bottom: 3px solid ${darkMode ? '#2d3748' : '#5a67d8'};
                }

                .table-enhanced tbody tr {
                    transition: all 0.3s ease;
                    border-bottom: 1px solid ${darkMode ? '#4a5568' : '#e2e8f0'};
                }

                .table-enhanced tbody tr:hover {
                    background: ${darkMode ? '#4a5568' : '#f7fafc'};
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
                }

                .table-enhanced tbody td {
                    padding: 18px 15px;
                    vertical-align: middle;
                    border: none;
                    color: ${darkMode ? '#e2e8f0' : '#2d3748'};
                    transition: all 0.3s ease;
                }

                /* Narrower desktop windows: tighter cells so the table fits its box */
                @media (max-width: 1100px) {
                    .enhanced-input {
                        padding: 15px 12px;
                    }

                    .table-enhanced thead th {
                        padding: 14px 8px;
                        font-size: 0.8rem;
                        letter-spacing: 0.4px;
                    }

                    .table-enhanced tbody td {
                        padding: 12px 8px;
                    }
                }

                .loading-spinner {
                    display: inline-block;
                    width: 16px;
                    height: 16px;
                    border: 2px solid transparent;
                    border-top: 2px solid currentColor;
                    border-radius: 50%;
                    animation: spin 1s linear infinite;
                    margin-right: 8px;
                }

                .confirm-delete {
                    background: linear-gradient(135deg, #f56565 0%, #e53e3e 100%) !important;
                    animation: pulse 1s infinite;
                    border: 2px solid #e53e3e;
                }

                .total-row {
                    background: linear-gradient(135deg, #38a169 0%, #2f855a 100%);
                    color: white;
                    font-weight: 700;
                }

                .total-row td {
                    color: white !important;
                    font-size: 1.1rem;
                }

                .no-items {
                    text-align: center;
                    padding: 60px 20px;
                    background: linear-gradient(135deg, #ff6b6b 0%, #ee5a24 100%);
                    color: white;
                    border-radius: 20px;
                    font-size: 1.2rem;
                    font-weight: 600;
                    box-shadow: 0 5px 15px rgba(255, 107, 107, 0.4);
                }

                .loading-container {
                    text-align: center;
                    padding: 40px;
                    color: ${darkMode ? '#e2e8f0' : '#2d3748'};
                }

                .large-spinner {
                    width: 40px;
                    height: 40px;
                    border: 4px solid ${darkMode ? '#4a5568' : '#e2e8f0'};
                    border-top: 4px solid #667eea;
                    border-radius: 50%;
                    animation: spin 1s linear infinite;
                    margin: 0 auto 15px;
                }

                .item-name-badge {
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                    padding: 6px 12px;
                    border-radius: 20px;
                    font-weight: 600;
                    display: inline-block;
                    box-shadow: 0 2px 8px rgba(102, 126, 234, 0.4);
                }

                .main-budget-badge {
                    background: linear-gradient(135deg, #38a169 0%, #2f855a 100%);
                    color: white;
                    padding: 6px 12px;
                    border-radius: 20px;
                    font-weight: 600;
                    display: inline-block;
                    box-shadow: 0 2px 8px rgba(56, 161, 105, 0.4);
                }

                .amount-display {
                    font-weight: 700;
                    font-size: 1.1em;
                    color: ${darkMode ? '#68d391' : '#38a169'};
                }

                .date-display {
                    color: ${darkMode ? '#a0aec0' : '#718096'};
                    font-weight: 500;
                }

                .btn-table {
                    padding: 8px 12px;
                    border: none;
                    border-radius: 8px;
                    font-weight: 600;
                    font-size: 0.8rem;
                    cursor: pointer;
                    transition: all 0.3s ease;
                    margin: 2px;
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    white-space: nowrap;
                    min-width: auto;
                }

                .btn-edit-table {
                    background: linear-gradient(135deg, #4299e1 0%, #3182ce 100%);
                    color: white;
                    box-shadow: 0 2px 8px rgba(66, 153, 225, 0.4);
                }

                .btn-edit-table:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(66, 153, 225, 0.6);
                }

                .btn-delete-table {
                    background: linear-gradient(135deg, #f56565 0%, #e53e3e 100%);
                    color: white;
                    box-shadow: 0 2px 8px rgba(245, 101, 101, 0.4);
                }

                .btn-delete-table:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(245, 101, 101, 0.6);
                }

                .btn-save-table {
                    background: linear-gradient(135deg, #38a169 0%, #2f855a 100%);
                    color: white;
                    box-shadow: 0 2px 8px rgba(56, 161, 105, 0.4);
                }

                .btn-save-table:hover:not(.btn-disabled) {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(56, 161, 105, 0.6);
                }

                .btn-cancel-table {
                    background: linear-gradient(135deg, #a0aec0 0%, #718096 100%);
                    color: white;
                    box-shadow: 0 2px 8px rgba(160, 174, 192, 0.4);
                }

                .btn-cancel-table:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(160, 174, 192, 0.6);
                }

                @keyframes slideIn {
                    from { transform: translateY(-20px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }

                @keyframes spin {
                    to { transform: rotate(360deg); }
                }

                @keyframes pulse {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0.7; }
                }

                @media (max-width: 768px) {
                    .input-group {
                        flex-direction: column;
                        align-items: stretch;
                    }
                    
                    .enhanced-input {
                        min-width: unset;
                        margin-bottom: 10px;
                    }
                    
                    .btn-enhanced {
                        width: 100%;
                        margin: 5px 0;
                        padding: 10px 16px;
                        font-size: 0.9rem;
                    }
                    
                    .budget-section {
                        padding: 20px;
                    }
                    
                    .btn-table {
                        padding: 4px 8px;
                        font-size: 0.7rem;
                        gap: 2px;
                    }
                }
            `}</style>
            
            {/* Budget Header */}
            <div className="budget-header shimmer-header">
                <h5><Wallet size={20} className="icon-gap" />Budget Management</h5>
                <p className="budget-subtitle">Decide what you plan to spend each month and see how it is going</p>
            </div>

            {/* Success/Error Messages */}
            {success && (
                <div className="alert-success">
                    <strong><CheckCircle2 size={16} className="icon-gap-sm" />Success!</strong> {success}
                </div>
            )}
            
            {error && (
                <div className="alert-danger">
                    <strong><XCircle size={16} className="icon-gap-sm" />Error!</strong> {error}
                </div>
            )}

            {/* Set Main Budget Section */}
            <div className="budget-section">
                <h5 className="budget-title"><Target size={20} className="icon-gap" />Your Monthly Budget</h5>
                <p style={{ textAlign: 'center', marginTop: '-15px', marginBottom: '25px', color: darkMode ? '#a0aec0' : '#718096' }}>
                    {hasMainBudget
                        ? <>Right now it is <strong>{formatCurrency(monthlyBudget)}</strong> a month. Type a new amount to change it.</>
                        : 'How much do you plan to spend in total each month?'}
                </p>
                <div className="input-group">
                    <input 
                        type="number"
                        id="Set budget"
                        value={isNaN(newBudget) ? '' : newBudget} 
                        onChange={(e) => {
                            const value = e.target.value;
                            setNewBudget(value === '' ? '' : parseFloat(value));
                        }}
                        className={`enhanced-input ${validated ? 'is-valid' : 'is-invalid'}`}
                        placeholder="Monthly budget amount"
                        disabled={loading}
                    />
                    <button 
                        className={`btn-enhanced btn-primary-enhanced ${loading ? 'btn-disabled' : ''}`} 
                        onClick={handleSetBudget}
                        disabled={loading}
                    >
                        {loading ? <span className="loading-spinner"></span> : ''}
                        <Target size={16} className="icon-gap-sm" />{hasMainBudget ? 'Update Budget' : 'Set Budget'}
                    </button>
                    <button 
                        className={`btn-enhanced btn-warning-enhanced ${loading ? 'btn-disabled' : ''}`} 
                        onClick={resetBudget}
                        disabled={loading}
                    >
                        {loading ? <span className="loading-spinner"></span> : ''}
                        <RotateCcw size={16} className="icon-gap-sm" />Reset
                    </button>
                </div>
            </div>

            {/* Add New Budget Section */}
            <div className="budget-section">
                <h5 className="budget-title"><ClipboardList size={20} className="icon-gap" />Add a Spending Limit</h5>
                <p style={{ textAlign: 'center', marginTop: '-15px', marginBottom: '25px', color: darkMode ? '#a0aec0' : '#718096' }}>
                    Optional. A limit is part of your monthly budget, not extra money on top of it. Use the same
                    category name as your X-penses to see how much of it you have used.
                </p>
                <div className="input-group">
                    <input
                        type="text"
                        list="budget-category-suggestions"
                        placeholder="Category (e.g., Groceries)"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="enhanced-input"
                        id="item-name"
                        name="item-name"
                        autoComplete="off"
                        disabled={loading}
                    />
                    <datalist id="budget-category-suggestions">
                        {categoryNames.map(categoryName => <option key={categoryName} value={categoryName} />)}
                    </datalist>
                    <input
                        type="number"
                        placeholder="Monthly limit"
                        value={isNaN(amount) ? '' : amount}
                        onChange={(e) => {
                            const value = e.target.value;
                            setAmount(value === '' ? '' : parseFloat(value));
                        }}
                        className="enhanced-input"
                        id="item-amount"
                        name="item-amount"
                        disabled={loading}
                    />
                    <button 
                        className={`btn-enhanced btn-success-enhanced ${loading ? 'btn-disabled' : ''}`} 
                        onClick={addItem}
                        disabled={loading}
                    >
                        {loading ? <span className="loading-spinner"></span> : ''}
                        <Plus size={16} className="icon-gap-sm" />Add Limit
                    </button>
                </div>
            </div>
            {/* Budget Items Table */}
            <div className="budget-section">
                <h5 className="budget-title"><BarChart3 size={20} className="icon-gap" />Budget Overview</h5>
                {loading && items.length === 0 ? (
                    <div className="loading-container">
                        <div className="large-spinner"></div>
                        <p>Loading your budget data...</p>
                    </div>
                ) : (
                    <div className="table-enhanced">
                        <table className="table table-striped table-hover table-bordered responsive-table">
                            <thead>
                                <tr>
                                    <th><FileText size={14} className="icon-gap-sm" />Name</th>
                                    <th><DollarSign size={14} className="icon-gap-sm" />Monthly Amount</th>
                                    <th><BarChart3 size={14} className="icon-gap-sm" />Spent This Month</th>
                                    <th><Settings size={14} className="icon-gap-sm" />Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.length > 0 ? (
                                    tableRows.map(({ item, index }) => (
                                        <tr key={item.id ?? index}>
                                            <td data-label="Name">
                                                {item.item_name === MAIN_BUDGET_NAME ? (
                                                    <span className="main-budget-badge" style={item.id === currentMainId ? undefined : { opacity: 0.6 }}>
                                                        <Target size={14} className="icon-gap-sm" />{item.id === currentMainId ? 'Monthly Budget' : 'Older monthly budget (not used)'}
                                                    </span>
                                                ) : (
                                                    <span className="item-name-badge">
                                                        <Pin size={14} className="icon-gap-sm" />{item.item_name}
                                                    </span>
                                                )}
                                            </td>
                                            <td data-label="Amount">
                                                {editingIndex === index ? (
                                                    <input
                                                        type="number"
                                                        value={editAmount}
                                                        onChange={(e) => setEditAmount(e.target.value)}
                                                        className="enhanced-input"
                                                        style={{ width: '150px', padding: '8px 12px' }}
                                                    />
                                                ) : (
                                                    <span className="amount-display">
                                                        {formatCurrency(item.amount)}
                                                    </span>
                                                )}
                                            </td>
                                            <td data-label="Spent This Month">
                                                {renderSpent(item)}
                                            </td>
                                            <td data-label="Actions">
                                                {editingIndex === index ? (
                                                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                                        <button 
                                                            className={`btn-table btn-save-table ${loading ? 'btn-disabled' : ''}`} 
                                                            onClick={() => saveBudget(index)}
                                                            disabled={loading}
                                                        >
                                                            {loading ? <span className="loading-spinner" style={{ width: '12px', height: '12px' }}></span> : ''}
                                                            <Save size={14} className="icon-gap-sm" />Save
                                                        </button>
                                                        <button 
                                                            className="btn-table btn-cancel-table" 
                                                            onClick={cancelEdit}
                                                        >
                                                            <X size={14} className="icon-gap-sm" />Cancel
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                                        <button 
                                                            className="btn-table btn-edit-table" 
                                                            onClick={() => editBudget(index)}
                                                        >
                                                            <Pencil size={14} className="icon-gap-sm" />Edit
                                                        </button>
                                                        <button 
                                                            className={`btn-table ${deleteConfirm === index ? 'confirm-delete' : 'btn-delete-table'}`}
                                                            onClick={() => deleteItem(index)}
                                                        >
                                                            {deleteConfirm === index ? <><TriangleAlert size={14} className="icon-gap-sm" />Confirm?</> : <><Trash2 size={14} className="icon-gap-sm" />Delete</>}
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan="4" className="no-items">
                                            <div>
                                                <h4><Target size={22} className="icon-gap" />Start Your Budget Journey!</h4>
                                                <p>Set your monthly budget above, then add limits for the categories you want to watch.</p>
                                                <small><Lightbulb size={14} className="icon-gap-sm" />Pro tip: try limits for Groceries, Entertainment and Utilities</small>
                                            </div>
                                        </td>
                                    </tr>
                                )}
                                {items.length > 0 && (
                                    <tr className="total-row">
                                        <td><strong><Wallet size={16} className="icon-gap-sm" />LEFT THIS MONTH</strong></td>
                                        <td><strong>{monthlyBudget > 0 ? formatCurrency(leftThisMonth) : 'Set a budget'}</strong></td>
                                        <td colSpan="2">
                                            <small><Lightbulb size={14} className="icon-gap-sm" />
                                                {monthlyBudget <= 0
                                                    ? 'Set your monthly budget above to see what is left.'
                                                    : leftThisMonth < 0
                                                        ? `You are over your monthly budget by ${formatCurrency(-leftThisMonth)}.`
                                                        : !hasMainBudget
                                                            ? 'You have not set a monthly budget yet, so your limits are added together.'
                                                            : limitsTotal > monthlyBudget
                                                                ? `Your limits add up to ${formatCurrency(limitsTotal)}, which is more than your monthly budget.`
                                                                : 'Your monthly budget minus what you have spent this month.'}
                                            </small>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

export default Budget;
