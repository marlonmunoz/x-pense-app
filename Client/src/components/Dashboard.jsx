import React, { useEffect, useState } from "react";
import { api } from "../config/api";
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import { useNavigate } from "react-router-dom";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend, Filler, ArcElement } from 'chart.js';
// import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts'
import { CircularProgressbar, buildStyles} from 'react-circular-progressbar'
import AIInsightsPanel from './AIInsightsPanel';
import { Activity, ArrowUpRight, BarChart3, Bitcoin, Briefcase, ChartLine, ChartPie, CheckCircle2, ClipboardList, Coins, CreditCard, DollarSign, Flag, LayoutGrid, Minus, Pause, Pencil, Percent, PiggyBank, Play, Plus, Receipt, Save, Scale, Table, Target, Trash2, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react';
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend, Filler, ArcElement);

function Dashboard({ transactions =[], balance = 0, totalAmount, darkMode,formatCurrency, goals, setGoals, formatDate, goalsProgress, setGoalsProgress, totalBudgetAmount, monthlyBudget = 0, cashOnHand = 0, bankAccountBalance = 0, savings = 0, parseDate, setItems, setBalances, setCashOnHand, setBankAccountBalance, setSavings, setTransactions, setAmounts, addedInvestments, setAddedInvestments }) {

  const navigate = useNavigate();
  const [investments, setInvestments] = useState([]);
  const [totalPrice, setTotalPrice] = useState(0);
  const [editIndex, setEditIndex] = useState(null);
  const [editAmount, setEditAmount] = useState("");
  
  // Interactive chart states
  const [chartType, setChartType] = useState('line');
  const [timeRange, setTimeRange] = useState('all');
  const [animationsEnabled, setAnimationsEnabled] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');
  
  // Overview interactive states
  const [selectedOverviewItem, setSelectedOverviewItem] = useState(null);
  const [showOverviewChart, setShowOverviewChart] = useState(false);
  const [overviewAnimations, setOverviewAnimations] = useState(true);
  
  // Goals interactive states
  const [selectedGoal, setSelectedGoal] = useState(null);
  const [goalsViewMode, setGoalsViewMode] = useState('cards'); // 'cards', 'list', 'chart'
  const [goalsAnimations, setGoalsAnimations] = useState(true);
  const [showGoalsChart, setShowGoalsChart] = useState(false);
  
  // Investments interactive states
  const [selectedInvestment, setSelectedInvestment] = useState(null);
  const [investmentsViewMode, setInvestmentsViewMode] = useState('cards'); // 'cards', 'table', 'chart'
  const [investmentsAnimations, setInvestmentsAnimations] = useState(true);
  const [showInvestmentsChart, setShowInvestmentsChart] = useState(false);
  
  const totalInvestments = addedInvestments.reduce((sum, investment) => sum + parseFloat(investment.total_price), 0).toFixed(2);
  
  // Calculate total saved amount from all goals
  const totalGoalsSaved = goalsProgress.reduce((sum, goal) => sum + parseFloat(goal.saved || 0), 0);
  
  const totalGoalsTarget = goalsProgress.reduce((sum, goal) => sum + parseFloat(goal.target || 0), 0);
  const goalsPercent = totalGoalsTarget > 0 ? Math.min((totalGoalsSaved / totalGoalsTarget) * 100, 100) : 0;

  // Net worth is what you own: your accounts plus your investments.
  //  - A budget is a plan, not money, so it is not added.
  //  - Money saved for goals is normally already part of your savings, so it is not added again.
  //  - Spending is not subtracted: your balance is the amount you have left after spending it.
  const netWorth = balance + parseFloat(totalPrice);

  // What was spent in the current calendar month. The server sends dates as UTC midnight, so the
  // same time-zone correction as parseDate is applied, or the 1st could land in the previous month.
  const todayDate = new Date();
  const spentThisMonth = transactions.reduce((sum, transaction) => {
    const day = new Date(transaction.date);
    day.setMinutes(day.getMinutes() + day.getTimezoneOffset());
    const isThisMonth = day.getFullYear() === todayDate.getFullYear() && day.getMonth() === todayDate.getMonth();
    return isThisMonth ? sum + parseFloat(transaction.amount) : sum;
  }, 0);
  const hasMonthlyBudget = monthlyBudget > 0;
  const leftToSpend = monthlyBudget - spentThisMonth;
  const budgetUsedPercent = hasMonthlyBudget ? Math.min((spentThisMonth / monthlyBudget) * 100, 100) : 0;
  
  // Enhanced data processing for interactive charts
  const filterTransactionsByTimeRange = (transactions, range) => {
    const now = new Date();
    const filtered = transactions.filter(transaction => {
      const transactionDate = new Date(transaction.date);
      switch(range) {
        case 'week':
          return (now - transactionDate) <= 7 * 24 * 60 * 60 * 1000;
        case 'month':
          return (now - transactionDate) <= 30 * 24 * 60 * 60 * 1000;
        case '3months':
          return (now - transactionDate) <= 90 * 24 * 60 * 60 * 1000;
        default:
          return true;
      }
    });
    return filtered;
  };

  const filterTransactionsByCategory = (transactions, category) => {
    if (category === 'all') return transactions;
    return transactions.filter(transaction => 
      transaction.category && transaction.category.toLowerCase() === category.toLowerCase()
    );
  };

  const sortedTransactions = transactions.sort((a, b) => new Date(a.date) - new Date(b.date));
  const filteredTransactions = filterTransactionsByCategory(
    filterTransactionsByTimeRange(sortedTransactions, timeRange), 
    selectedCategory
  );
  
  const formattedTransactions = filteredTransactions.map(transaction => ({
    ...transaction,
    date: formatDate(parseDate(transaction.date))
  }));

  // Get unique categories for filter dropdown
  const categories = ['all', ...new Set(transactions.map(t => t.category).filter(Boolean))];


  // FETCHING DATA FOR OVERVIEW TABLE
  // GOAL.jsx ==============================================>>>>
  useEffect(() => {
      // Fetch goals from the backend
      console.log('Loaded from Goal.jsx component');
      api.get('/goals')
        .then(response => {
          const goals = response.data.map(goal => ({
            ...goal,
            progress: (goal.saved / goal.target) * 100
          }));
          setGoalsProgress(goals);
        })
        .catch(error => {
          console.error('Error fetching goals:', error);
        });
  }, []);
  // BUDGET.jsx =============================================>>>>
  useEffect (() => {
    console.log('Loaded from Budget.jsx component');
    api.get('/budgets')
      .then(response => {
        const adjustedBudgets = response.data.map(budget => ({
          ...budget,
          date: parseDate(budget.date)
        }));
        setItems(adjustedBudgets);
      })
      .catch(error => {
        console.error('Error fetching budgets:', error)
      })
  },[])
  // BALANCE.jsx =============================================>>>>
  useEffect(() => {
    // Fetch balances from the backend
    console.log('Loaded from Balance.jsx component');
    api.get('/balance')
      .then(response => {
        if (Array.isArray(response.data)) {
          const fetchedBalances = response.data.map(balance => ({
            ...balance,
            total: balance.cash_on_hand + balance.bank_account_balance + balance.savings, // Calculate total
            id: balance.id // Ensure each balance has an id
          }));
          setBalances(fetchedBalances);
          // Every account counts (the Balance page adds them all up), not just the first one.
          setCashOnHand(fetchedBalances.reduce((sum, b) => sum + b.cash_on_hand, 0));
          setBankAccountBalance(fetchedBalances.reduce((sum, b) => sum + b.bank_account_balance, 0));
          setSavings(fetchedBalances.reduce((sum, b) => sum + b.savings, 0));
        } else if (response.data && typeof response.data === 'object') {
          const balance = {
            ...response.data,
            total: response.data.cash_on_hand + response.data.bank_account_balance + response.data.savings // Calculate total
          };
          setBalances([balance]); // Wrap the single object in an array
          setCashOnHand(balance.cash_on_hand);
          setBankAccountBalance(balance.bank_account_balance);
          setSavings(balance.savings);
        } else {
          console.error('Fetched data is not an array or object:', response.data);
        }
      })
      .catch(error => {
        console.error('Error fetching balances:', error);
      });
  }, []);
  useEffect(() => {
    console.log('TRANSACTIONS COMPONENT');
    
    console.log('Fetching transactions...'); // logs 01
    api.get('/transactions')
    .then(response => {
        console.log('Fetched transactions:', response.data); // log 02
        setTransactions(response.data)
    })
    .catch(error => console.log('Error fetching transactions', error));
  }, []);
  // INVESTMENTS.jsx =============================================>>>>
  useEffect(() => {
    api.get('/investments')
        .then(response => {
          console.log('Fetched from Investments:', response.data);
            // setInvestments(response.data);
            setAddedInvestments(response.data);
            calculateTotalPrice(response.data);
        })
        .catch(error => console.log('Error fetching investments', error));
  }, []);

  const calculateTotalPrice = (investments) => {
    const total = investments.reduce((sum, investment) => sum + investment.total_price, 0);
    setTotalPrice(total);
  };

  useEffect(() => {
    calculateTotalPrice(addedInvestments);
  }, [addedInvestments]);
    
  const CustomTooltip = ({ active, payload}) => {
      if (active && payload && payload.length) {
          const { date, amount, description } = payload[0].payload;
          return (
              <div style={{ backgroundColor: darkMode ? '#333' : '#fff', color: darkMode ? '#fff' : '#000', padding: '10px', border: '1px solid #ccc'}} >
                  <p>{`Date: ${date}`}</p>
                  <p>{`Amount: ${amount}`}</p>
                  <p>{`Description: ${description}`}</p>
              </div>
          );
      }
      return null;
  }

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
  };

  // EDIT AMOUNT 
  const handleEditInvestment = (index) => {
    setEditIndex(index);
    setEditAmount(addedInvestments[index].amount);
  };

  const handleSaveInvestment = (index) => {
    const updatedInvestments = [ ...addedInvestments];
    const investment = updatedInvestments[index];
    const amount = parseFloat(editAmount);
    if (!isNaN(amount)) {
        investment.amount = amount;
        if (investment.pricePerUnit) {
            investment.total_price = amount * investment.pricePerUnit;
        } else {
            console.error('pricePerUnit is not defined for investment:', investment);
        }

        // Make PUT request to update investment in the backend
        api.put(`/investments/${investment.id}`, {
            amount: investment.amount,
            totalPrice: investment.total_price
        })
        .then(response => {
            setAddedInvestments(updatedInvestments);
            setEditIndex(null);
            setEditAmount("");
        })
        .catch(error => {
            console.error('Error updating investment:', error);
        });
    } else {
        console.error('Invalid amount:', editAmount);
    }
  };

  const handleCancelEdit = () => {
    setEditIndex(null);
    setEditAmount("");
  }

  // Enhanced chart data configuration
  const generateChartData = () => {
    const labels = formattedTransactions.map(transaction => transaction.date);
    const amounts = formattedTransactions.map(transaction => parseFloat(transaction.amount));
    
    const baseConfig = {
      labels: labels,
      datasets: [{
        label: 'Transaction Amount ($)',
        data: amounts,
        borderColor: darkMode ? 'rgba(255, 193, 7, 1)' : 'rgba(54, 162, 235, 1)',
        backgroundColor: darkMode ? 'rgba(255, 193, 7, 0.2)' : 'rgba(54, 162, 235, 0.2)',
        borderWidth: 3,
        pointRadius: 6,
        pointHoverRadius: 8,
        pointBackgroundColor: darkMode ? 'rgba(255, 193, 7, 1)' : 'rgba(54, 162, 235, 1)',
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        tension: 0.4,
        fill: chartType === 'line'
      }]
    };

    // Adjust dataset for different chart types
    if (chartType === 'bar') {
      baseConfig.datasets[0].backgroundColor = amounts.map((_, index) => 
        `hsla(${(index * 137.5) % 360}, 70%, 60%, 0.8)`
      );
      baseConfig.datasets[0].borderColor = amounts.map((_, index) => 
        `hsla(${(index * 137.5) % 360}, 70%, 50%, 1)`
      );
    } else if (chartType === 'doughnut') {
      // Group by category for doughnut chart
      const categoryData = {};
      formattedTransactions.forEach(transaction => {
        const category = transaction.category || 'Uncategorized';
        categoryData[category] = (categoryData[category] || 0) + parseFloat(transaction.amount);
      });
      
      return {
        labels: Object.keys(categoryData),
        datasets: [{
          label: 'Amount by Category ($)',
          data: Object.values(categoryData),
          backgroundColor: Object.keys(categoryData).map((_, index) => 
            `hsla(${(index * 137.5) % 360}, 70%, 60%, 0.8)`
          ),
          borderColor: Object.keys(categoryData).map((_, index) => 
            `hsla(${(index * 137.5) % 360}, 70%, 50%, 1)`
          ),
          borderWidth: 2,
          hoverOffset: 4
        }]
      };
    }

    return baseConfig;
  };

  const data = generateChartData();

  // Enhanced chart options with interactivity
  const generateChartOptions = () => {
    const baseOptions = {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: animationsEnabled ? 1000 : 0,
        easing: 'easeInOutQuart'
      },
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: {
            color: darkMode ? '#fff' : '#000',
            usePointStyle: true,
            padding: 20,
            font: {
              size: 12,
              weight: 'bold'
            }
          },
        },
        tooltip: {
          backgroundColor: darkMode ? 'rgba(51, 51, 51, 0.9)' : 'rgba(255, 255, 255, 0.9)',
          titleColor: darkMode ? '#fff' : '#000',
          bodyColor: darkMode ? '#fff' : '#000',
          borderColor: darkMode ? '#ffc107' : '#007bff',
          borderWidth: 1,
          cornerRadius: 8,
          displayColors: true,
          callbacks: {
            title: function(context) {
              return chartType === 'doughnut' ? 'Category Breakdown' : `Date: ${context[0].label}`;
            },
            label: function(context) {
              if (chartType === 'doughnut') {
                const total = context.dataset.data.reduce((sum, value) => sum + value, 0);
                const percentage = ((context.raw / total) * 100).toFixed(1);
                return `${context.label}: $${context.raw.toFixed(2)} (${percentage}%)`;
              } else {
                const transaction = formattedTransactions[context.dataIndex];
                return [
                  `Amount: $${context.raw}`,
                  `Description: ${transaction?.description || 'No Description'}`,
                  `Category: ${transaction?.category || 'Uncategorized'}`
                ];
              }
            }
          }
        },
      },
      onClick: (event, elements) => {
        if (elements.length > 0) {
          const elementIndex = elements[0].index;
          if (chartType !== 'doughnut') {
            const transaction = formattedTransactions[elementIndex];
            console.log('Clicked transaction:', transaction);
            // You can add more interaction logic here
          }
        }
      }
    };

    // Add scales only for line and bar charts
    if (chartType !== 'doughnut') {
      baseOptions.scales = {
        x: {
          title: {
            display: true,
            text: 'Date',
            color: darkMode ? '#fff' : '#000',
            font: {
              size: 14,
              weight: 'bold'
            }
          },
          ticks: {
            color: darkMode ? '#fff' : '#000',
            maxTicksLimit: 10
          },
          grid: {
            color: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)'
          }
        },
        y: {
          title: {
            display: true,
            text: 'Amount ($)',
            color: darkMode ? '#fff' : '#000',
            font: {
              size: 14,
              weight: 'bold'
            }
          },
          ticks: {
            color: darkMode ? '#fff' : '#000',
            callback: function(value) {
              return '$' + value.toFixed(2);
            }
          },
          grid: {
            color: darkMode ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)'
          }
        }
      };
    }

    return baseOptions;
  };

  const options = generateChartOptions();
  
  // The overview chart shows where your money is. These slices add up to the Net Worth.
  const overviewSlices = [
    { name: 'Cash on hand', value: cashOnHand, rgb: '23, 162, 184' },
    { name: 'Bank account', value: bankAccountBalance, rgb: '0, 123, 255' },
    { name: 'Savings', value: savings, rgb: '40, 167, 69' },
    { name: 'Investments', value: parseFloat(totalPrice) || 0, rgb: '108, 117, 125' },
  ];
  const overviewData = {
    labels: overviewSlices.map(slice => slice.name),
    datasets: [{
      label: 'Where your money is ($)',
      data: overviewSlices.map(slice => slice.value),
      backgroundColor: overviewSlices.map(slice => `rgba(${slice.rgb}, 0.8)`),
      borderColor: overviewSlices.map(slice => `rgba(${slice.rgb}, 1)`),
      borderWidth: 2,
      hoverOffset: 10
    }]
  };

  const overviewChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: overviewAnimations ? 1200 : 0,
      easing: 'easeInOutBounce'
    },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: {
          color: darkMode ? '#fff' : '#000',
          usePointStyle: true,
          padding: 15,
          font: {
            size: 11,
            weight: 'bold'
          }
        }
      },
      tooltip: {
        backgroundColor: darkMode ? 'rgba(51, 51, 51, 0.9)' : 'rgba(255, 255, 255, 0.9)',
        titleColor: darkMode ? '#fff' : '#000',
        bodyColor: darkMode ? '#fff' : '#000',
        borderColor: darkMode ? '#ffc107' : '#007bff',
        borderWidth: 2,
        cornerRadius: 8,
        callbacks: {
          label: function(context) {
            const percentage = netWorth > 0 ? ((context.raw / netWorth) * 100).toFixed(1) : '0.0';
            return `${context.label}: $${context.raw.toFixed(2)} (${percentage}%)`;
          }
        }
      }
    },
    onClick: (event, elements) => {
      if (elements.length > 0) {
        setSelectedOverviewItem(overviewSlices[elements[0].index].name);
      }
    }
  };

  // Function to get color for overview items
  const getOverviewItemColor = (itemName) => {
    const colors = {
      'Balance': '#17a2b8',
      'Investments': '#6c757d',
      'Net Worth': darkMode ? '#ffffff' : '#000000',
      'Monthly Budget': '#28a745',
      'Spent This Month': '#dc3545',
      'Goals Saved': '#ffc107',
      'Cash on hand': '#17a2b8',
      'Bank account': '#007bff',
      'Savings': '#28a745'
    };
    return colors[itemName] || (darkMode ? '#ffffff' : '#000000');
  };

  // Function to get icon for overview items
  const getOverviewItemIcon = (itemName) => {
    const icons = {
      'Balance': <CreditCard size="1em" />,
      'Investments': <TrendingUp size="1em" />,
      'Net Worth': <Scale size="1em" />,
      'Monthly Budget': <PiggyBank size="1em" />,
      'Spent This Month': <Receipt size="1em" />,
      'Goals Saved': <Target size="1em" />,
      'Cash on hand': <Coins size="1em" />,
      'Bank account': <CreditCard size="1em" />,
      'Savings': <PiggyBank size="1em" />
    };
    return icons[itemName] || <ClipboardList size="1em" />;
  };

  // Goals helper functions
  const getGoalColor = (progress, index) => {
    if (progress >= 100) return '#28a745'; // Green for completed
    if (progress >= 75) return '#17a2b8';  // Teal for near completion
    if (progress >= 50) return '#ffc107';  // Yellow for halfway
    if (progress >= 25) return '#fd7e14';  // Orange for started
    return '#dc3545'; // Red for just started
  };

  const getGoalIcon = (progress) => {
    // The icon reflects how far along the goal is
    if (progress >= 100) return <CheckCircle2 size="1em" />;
    if (progress >= 75) return <TrendingUp size="1em" />;
    if (progress >= 50) return <Target size="1em" />;
    if (progress >= 25) return <ArrowUpRight size="1em" />;
    return <Flag size="1em" />;
  };

  const getProgressLabel = (progress) => {
    if (progress >= 100) return 'Completed';
    if (progress >= 75) return 'Almost there';
    if (progress >= 50) return 'Halfway';
    if (progress >= 25) return 'Good start';
    return 'Just started';
  };

  // Goals chart data
  const goalsChartData = {
    labels: goalsProgress.map(goal => goal.name),
    datasets: [{
      label: 'Goals Progress (%)',
      data: goalsProgress.map(goal => (goal.saved / goal.target) * 100),
      backgroundColor: goalsProgress.map((goal, index) => {
        const progress = (goal.saved / goal.target) * 100;
        return getGoalColor(progress, index) + '80'; // Add transparency
      }),
      borderColor: goalsProgress.map((goal, index) => {
        const progress = (goal.saved / goal.target) * 100;
        return getGoalColor(progress, index);
      }),
      borderWidth: 2,
      hoverOffset: 8
    }]
  };

  const goalsChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: goalsAnimations ? 1500 : 0,
      easing: 'easeInOutElastic'
    },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: {
          color: darkMode ? '#fff' : '#000',
          usePointStyle: true,
          padding: 12,
          font: {
            size: 10,
            weight: 'bold'
          }
        }
      },
      tooltip: {
        backgroundColor: darkMode ? 'rgba(51, 51, 51, 0.9)' : 'rgba(255, 255, 255, 0.9)',
        titleColor: darkMode ? '#fff' : '#000',
        bodyColor: darkMode ? '#fff' : '#000',
        borderColor: darkMode ? '#ffc107' : '#007bff',
        borderWidth: 2,
        cornerRadius: 8,
        callbacks: {
          label: function(context) {
            const goal = goalsProgress[context.dataIndex];
            return [
              `Progress: ${context.raw.toFixed(1)}%`,
              `Saved: $${goal.saved.toFixed(2)}`,
              `Target: $${goal.target.toFixed(2)}`,
              `Remaining: $${(goal.target - goal.saved).toFixed(2)}`
            ];
          }
        }
      }
    },
    onClick: (event, elements) => {
      if (elements.length > 0) {
        const elementIndex = elements[0].index;
        const goal = goalsProgress[elementIndex];
        setSelectedGoal(selectedGoal?.id === goal.id ? null : goal);
      }
    }
  };
  
  // Investments helper functions
  const getInvestmentColor = (investment, index) => {
    const cryptoColors = {
      'bitcoin': '#f7931a',
      'btc': '#f7931a',
      'ethereum': '#627eea',
      'eth': '#627eea',
      'usdc': '#2775ca',
      'xrp': '#23292f',
      'ripple': '#23292f',
      'cardano': '#0033ad',
      'ada': '#0033ad',
      'solana': '#9945ff',
      'sol': '#9945ff'
    };
    
    const name = investment.name.toLowerCase();
    
    // Check for specific crypto colors
    for (const crypto in cryptoColors) {
      if (name.includes(crypto)) {
        return cryptoColors[crypto];
      }
    }
    
    // Fallback to dynamic colors based on performance
    const performanceColors = [
      '#28a745', // Green
      '#17a2b8', // Teal
      '#ffc107', // Yellow
      '#fd7e14', // Orange
      '#dc3545', // Red
      '#6f42c1', // Purple
      '#e83e8c', // Pink
      '#20c997'  // Mint
    ];
    
    return performanceColors[index % performanceColors.length];
  };

  // Plain-text symbol for coins that have one (used in chart text, which cannot hold an icon)
  const getInvestmentSymbol = (investment) => {
    const name = investment.name.toLowerCase();
    if (name.includes('bitcoin') || name.includes('btc')) return '₿';
    if (name.includes('ethereum') || name.includes('eth')) return 'Ξ';
    return '';
  };

  // Same idea for cards on screen: the symbol if there is one, otherwise a coin icon
  const getInvestmentIcon = (investment) => {
    const symbol = getInvestmentSymbol(investment);
    return symbol ? <span>{symbol}</span> : <Coins size="1em" />;
  };

  const getInvestmentPerformance = (investment) => {
    // Calculate performance based on price changes (mock data for demo)
    const mockPerformance = Math.random() * 20 - 10; // -10% to +10%
    return mockPerformance;
  };

  const getPerformanceLabel = (performance) => {
    if (performance > 5) return { label: 'Strong gain', class: 'success', icon: <TrendingUp size={12} /> };
    if (performance > 0) return { label: 'Gaining', class: 'success', icon: <TrendingUp size={12} /> };
    if (performance > -5) return { label: 'Stable', class: 'warning', icon: <Minus size={12} /> };
    return { label: 'Down', class: 'danger', icon: <TrendingDown size={12} /> };
  };

  // Investments chart data
  const investmentsChartData = {
    labels: addedInvestments.map(investment => investment.name),
    datasets: [{
      label: 'Investment Value ($)',
      data: addedInvestments.map(investment => investment.total_price),
      backgroundColor: addedInvestments.map((investment, index) => 
        getInvestmentColor(investment, index) + '80'
      ),
      borderColor: addedInvestments.map((investment, index) => 
        getInvestmentColor(investment, index)
      ),
      borderWidth: 3,
      hoverOffset: 12,
      hoverBorderWidth: 4
    }]
  };

  const investmentsChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: {
      duration: investmentsAnimations ? 1800 : 0,
      easing: 'easeInOutBack'
    },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: {
          color: darkMode ? '#fff' : '#000',
          usePointStyle: true,
          padding: 15,
          font: {
            size: 11,
            weight: 'bold'
          },
          generateLabels: function(chart) {
            const original = ChartJS.defaults.plugins.legend.labels.generateLabels;
            const labels = original.call(this, chart);
            
            return labels.map((label, index) => {
              const investment = addedInvestments[index];
              label.text = `${getInvestmentSymbol(investment)} ${label.text}`.trim();
              return label;
            });
          }
        }
      },
      tooltip: {
        backgroundColor: darkMode ? 'rgba(51, 51, 51, 0.9)' : 'rgba(255, 255, 255, 0.9)',
        titleColor: darkMode ? '#fff' : '#000',
        bodyColor: darkMode ? '#fff' : '#000',
        borderColor: darkMode ? '#ffc107' : '#007bff',
        borderWidth: 2,
        cornerRadius: 10,
        callbacks: {
          title: function(context) {
            const investment = addedInvestments[context[0].dataIndex];
            return `${getInvestmentSymbol(investment)} ${investment.name}`.trim();
          },
          label: function(context) {
            const investment = addedInvestments[context.dataIndex];
            const performance = getInvestmentPerformance(investment);
            return [
              `Value: $${context.raw.toFixed(2)}`,
              `Amount: ${investment.amount}`,
              `Price per unit: $${investment.pricePerUnit?.toFixed(2) || 'N/A'}`,
              `Performance: ${performance.toFixed(2)}%`,
              `Status: ${getPerformanceLabel(performance).label}`
            ];
          }
        }
      }
    },
    onClick: (event, elements) => {
      if (elements.length > 0) {
        const elementIndex = elements[0].index;
        const investment = addedInvestments[elementIndex];
        setSelectedInvestment(selectedInvestment?.id === investment.id ? null : investment);
      }
    }
  };
  

  return (
    <div className={`container-fluid ${darkMode ? 'dark-mode' : 'light-mode'}`} >
      <style>{`
        .dashboard-header {
          text-align: center;
          margin-bottom: 30px;
          padding: 30px;
          border-radius: 20px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
        }

        .dashboard-header h1 {
          font-size: 2.5rem;
          margin: 0;
          text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.3);
          font-weight: bold;
        }
      `}</style>
      <div className="row"  >
        <div className="col-12" >
            <div className="dashboard-header shimmer-header">
                <h1>Main Dashboard</h1>
            </div>
            
            {/* AI Insights Panel */}
            <AIInsightsPanel
              transactions={transactions}
              balance={balance}
              budget={monthlyBudget}
              goals={goalsProgress}
              investments={addedInvestments}
              darkMode={darkMode}
            />
            
            <div className="summary">
                <h5 style={{ 
                    fontSize: '1.8rem', 
                    margin: '0 0 10px 0', 
                    textShadow: '2px 2px 4px rgba(0, 0, 0, 0.3)',
                    color: darkMode ? '#e2e8f0' : '#2d3748'
                }}>Recent Transactions</h5> 
                <br />
                <button   onClick={() => navigate('/transactions')} className={`btn ${darkMode ? 'btn-light' : 'btn-dark'} responsive`}> View All Transactions</button>
            </div>
            <br />
            <div className={`charts border border-info section-box p-3 ml-7 ${darkMode ? 'bg-dark' : 'bg-light'}`}>
                {/* Interactive Chart Controls */}
                <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                  <div>
                    <h6 style={{ 
                        fontSize: '1.8rem', 
                        margin: '0 0 10px 0', 
                        textShadow: '2px 2px 4px rgba(0, 0, 0, 0.3)',
                        color: darkMode ? '#e2e8f0' : '#2d3748'
                    }}>Spending Over Time Graph</h6>
                    <p style={{color: 'gray'}}><sup>X-PENSE Transactions</sup></p>
                  </div>
                  
                  <div className="d-flex flex-wrap gap-2">
                    {/* Chart Type Selector */}
                    <div className="btn-group" role="group">
                      <button 
                        type="button" 
                        className={`btn btn-sm ${chartType === 'line' ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                        onClick={() => setChartType('line')}
                        title="Line Chart"
                      >
                        <ChartLine size={16} />
                      </button>
                      <button 
                        type="button" 
                        className={`btn btn-sm ${chartType === 'bar' ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                        onClick={() => setChartType('bar')}
                        title="Bar Chart"
                      >
                        <BarChart3 size={16} />
                      </button>
                      <button 
                        type="button" 
                        className={`btn btn-sm ${chartType === 'doughnut' ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                        onClick={() => setChartType('doughnut')}
                        title="Doughnut Chart"
                      >
                        <ChartPie size={16} />
                      </button>
                    </div>

                    {/* Time Range Filter */}
                    <select 
                      className={`form-select form-select-sm ${darkMode ? 'bg-dark text-light' : ''}`}
                      value={timeRange}
                      onChange={(e) => setTimeRange(e.target.value)}
                      style={{width: 'auto'}}
                    >
                      <option value="all">All Time</option>
                      <option value="week">Last Week</option>
                      <option value="month">Last Month</option>
                      <option value="3months">Last 3 Months</option>
                    </select>

                    {/* Category Filter */}
                    <select 
                      className={`form-select form-select-sm ${darkMode ? 'bg-dark text-light' : ''}`}
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      style={{width: 'auto'}}
                    >
                      {categories.map(category => (
                        <option key={category} value={category}>
                          {category === 'all' ? 'All Categories' : category}
                        </option>
                      ))}
                    </select>

                    {/* Animation Toggle */}
                    <button 
                      type="button"
                      className={`btn btn-sm ${animationsEnabled ? 'btn-success' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                      onClick={() => setAnimationsEnabled(!animationsEnabled)}
                      title={animationsEnabled ? 'Disable Animations' : 'Enable Animations'}
                    >
                      {animationsEnabled ? <Play size={16} /> : <Pause size={16} />}
                    </button>
                  </div>
                </div>

                {/* Chart Display */}
                <div style={{height: '400px', position: 'relative'}}>
                  {formattedTransactions.length === 0 ? (
                    <div className="text-center p-5">
                      <div className="mb-3 text-muted"><BarChart3 size={56} /></div>
                      <h5 className="text-muted">No Transactions Have Been Added!</h5>
                      <p className="text-muted">Start tracking your expenses to see spending patterns</p>
                      <button 
                        className={`btn ${darkMode ? 'btn-outline-light' : 'btn-outline-primary'}`}
                        onClick={() => navigate('/transactions')}
                      >
                        <Plus size={16} className="icon-gap-sm" /> Add Your First Transaction
                      </button>
                    </div>
                  ) : (
                    <>
                      {chartType === 'line' && <Line data={data} options={options} />}
                      {chartType === 'bar' && <Bar data={data} options={options} />}
                      {chartType === 'doughnut' && <Doughnut data={data} options={options} />}
                    </>
                  )}
                </div>

                {/* Chart Statistics */}
                <div className="mt-3 row">
                  <div className="col-md-3">
                    <small className={`text-${darkMode ? 'light' : 'muted'}`}>
                      Total Transactions: <strong>{filteredTransactions.length}</strong>
                    </small>
                  </div>
                  <div className="col-md-3">
                    <small className={`text-${darkMode ? 'light' : 'muted'}`}>
                      Total Amount: <strong>${filteredTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0).toFixed(2)}</strong>
                    </small>
                  </div>
                  <div className="col-md-3">
                    <small className={`text-${darkMode ? 'light' : 'muted'}`}>
                      Average: <strong>${filteredTransactions.length > 0 ? (filteredTransactions.reduce((sum, t) => sum + parseFloat(t.amount), 0) / filteredTransactions.length).toFixed(2) : '0.00'}</strong>
                    </small>
                  </div>
                  <div className="col-md-3">
                    <small className={`text-${darkMode ? 'light' : 'muted'}`}>
                      Time Range: <strong>{timeRange === 'all' ? 'All Time' : timeRange.charAt(0).toUpperCase() + timeRange.slice(1)}</strong>
                    </small>
                  </div>
                </div>
            </div>
            <br />
            <div className={`table-responsive border border-info section-box p-3 ml-7 ${darkMode ? 'bg-dark' : 'bg-light'}`}>
              <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                <div>
                  <h6 style={{ 
                      fontSize: '1.8rem', 
                      margin: '0 0 10px 0', 
                      textShadow: '2px 2px 4px rgba(0, 0, 0, 0.3)',
                      color: darkMode ? '#e2e8f0' : '#2d3748'
                  }}><Bitcoin size={26} className="icon-gap" />Crypto Investments</h6>
                  <p style={{ color: 'gray' }}><sup>Interactive Portfolio Tracking Dashboard</sup></p>
                </div>
                
                <div className="d-flex gap-2 flex-wrap">
                  {/* View Mode Selector */}
                  <div className="btn-group" role="group">
                    <button 
                      type="button" 
                      className={`btn btn-sm ${investmentsViewMode === 'cards' ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                      onClick={() => setInvestmentsViewMode('cards')}
                      title="Card View"
                    >
                      <LayoutGrid size={16} />
                    </button>
                    <button 
                      type="button" 
                      className={`btn btn-sm ${investmentsViewMode === 'table' ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                      onClick={() => setInvestmentsViewMode('table')}
                      title="Table View"
                    >
                      <Table size={16} />
                    </button>
                  </div>

                  {/* Investments Chart Toggle */}
                  <button 
                    type="button"
                    className={`btn btn-sm ${showInvestmentsChart ? 'btn-success' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                    onClick={() => setShowInvestmentsChart(!showInvestmentsChart)}
                    title={showInvestmentsChart ? 'Hide Portfolio Chart' : 'Show Portfolio Chart'}
                  >
                    {showInvestmentsChart ? <BarChart3 size={16} /> : <ChartLine size={16} />}
                  </button>
                  
                  {/* Animation Toggle */}
                  <button 
                    type="button"
                    className={`btn btn-sm ${investmentsAnimations ? 'btn-warning' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                    onClick={() => setInvestmentsAnimations(!investmentsAnimations)}
                    title={investmentsAnimations ? 'Disable Animations' : 'Enable Animations'}
                  >
                    {investmentsAnimations ? <Play size={16} /> : <Pause size={16} />}
                  </button>
                </div>
              </div>

              {/* Investments Chart */}
              {showInvestmentsChart && addedInvestments.length > 0 && (
                <div className="mb-4" style={{height: '350px', position: 'relative'}}>
                  <Doughnut data={investmentsChartData} options={investmentsChartOptions} />
                  {selectedInvestment && (
                    <div className={`alert ${darkMode ? 'alert-dark' : 'alert-light'} mt-2`} 
                         style={{border: `2px solid ${getInvestmentColor(selectedInvestment, 0)}`}}>
                      <strong>{getInvestmentIcon(selectedInvestment)} Selected: {selectedInvestment.name}</strong>
                      <br />
                      <small>
                        Value: ${selectedInvestment.total_price.toFixed(2)} • 
                        Amount: {selectedInvestment.amount} • 
                        Price: ${selectedInvestment.pricePerUnit?.toFixed(2) || 'N/A'}
                      </small>
                    </div>
                  )}
                </div>
              )}

              {addedInvestments.length === 0 ? (
                <div className="text-center p-5">
                  <div className="mb-3 text-muted"><Bitcoin size={56} /></div>
                  <h5 className="text-muted">No Investments Have Been Added!</h5>
                  <p className="text-muted">Start building your crypto portfolio today</p>
                  <button 
                    className={`btn ${darkMode ? 'btn-outline-light' : 'btn-outline-primary'}`}
                    onClick={() => navigate('/investments')}
                  >
                    <Plus size={16} className="icon-gap-sm" /> Add Your First Investment
                  </button>
                </div>
              ) : (
                <>
                  {/* Card View */}
                  {investmentsViewMode === 'cards' && (
                    <div className="row">
                      {addedInvestments.map((investment, index) => {
                        const investmentColor = getInvestmentColor(investment, index);
                        const performance = getInvestmentPerformance(investment);
                        const performanceInfo = getPerformanceLabel(performance);
                        const isSelected = selectedInvestment?.id === investment.id;
                        
                        return (
                          <div key={index} className="col-md-6 col-xl-4 mb-4">
                            <div 
                              className={`card h-100 ${darkMode ? 'bg-dark text-light' : 'bg-light'} border-0 shadow-sm`}
                              style={{ 
                                cursor: 'pointer',
                                transition: investmentsAnimations ? 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)' : 'none',
                                borderLeft: `5px solid ${investmentColor}`,
                                transform: isSelected ? 'scale(1.08) rotate(-1deg)' : 'scale(1)',
                                boxShadow: isSelected ? 
                                  `0 15px 40px ${investmentColor}50` : 
                                  '0 5px 20px rgba(0,0,0,0.1)',
                                background: isSelected ? 
                                  (darkMode ? `linear-gradient(135deg, #2d3748 0%, ${investmentColor}25 100%)` : `linear-gradient(135deg, #f8f9fa 0%, ${investmentColor}20 100%)`) :
                                  undefined
                              }}
                              onClick={() => setSelectedInvestment(isSelected ? null : investment)}
                              onMouseEnter={(e) => {
                                if (investmentsAnimations && !isSelected) {
                                  e.currentTarget.style.transform = 'translateY(-10px) scale(1.03)';
                                  e.currentTarget.style.boxShadow = `0 10px 30px ${investmentColor}40`;
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (investmentsAnimations) {
                                  e.currentTarget.style.transform = isSelected ? 'scale(1.08) rotate(-1deg)' : 'scale(1)';
                                  e.currentTarget.style.boxShadow = isSelected ? 
                                    `0 15px 40px ${investmentColor}50` : 
                                    '0 5px 20px rgba(0,0,0,0.1)';
                                }
                              }}
                            >
                              <div className="card-body p-4">
                                <div className="d-flex keep-row justify-content-between align-items-start mb-3">
                                  <div className="flex-grow-1">
                                    <h6 className="card-title mb-2 d-flex keep-row align-items-center" style={{color: investmentColor}}>
                                      <span style={{fontSize: '1.5rem', marginRight: '0.75rem'}}>
                                        {getInvestmentIcon(investment)}
                                      </span>
                                      <div>
                                        <div>{investment.name}</div>
                                        <small className={`badge bg-${performanceInfo.class} mt-1`}>
                                          {performanceInfo.icon} {performanceInfo.label}
                                        </small>
                                      </div>
                                    </h6>
                                  </div>
                                  
                                  <div className="text-end">
                                    <div 
                                      className="rounded-circle d-flex align-items-center justify-content-center"
                                      style={{
                                        width: '50px',
                                        height: '50px',
                                        backgroundColor: `${investmentColor}20`,
                                        border: `3px solid ${investmentColor}40`
                                      }}
                                    >
                                      <span style={{fontSize: '24px'}}>
                                        {getInvestmentIcon(investment)}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {/* Investment Value */}
                                <div className="text-center mb-3">
                                  <h3 className="mb-1" style={{color: investmentColor}}>
                                    {formatCurrency(investment.total_price)}
                                  </h3>
                                  <small className="text-muted">Portfolio Value</small>
                                </div>

                                {/* Investment Details */}
                                <div className="row text-center mb-3">
                                  <div className="col-6">
                                    <small className="text-muted">Amount</small>
                                    <div style={{color: investmentColor, fontWeight: 'bold'}}>
                                      {editIndex === index ? (
                                        <input
                                          type="number"
                                          value={editAmount}
                                          onChange={(e) => setEditAmount(e.target.value)}
                                          className={`form-control form-control-sm ${darkMode ? 'bg-dark text-light' : ''}`}
                                          style={{borderColor: investmentColor}}
                                        />
                                      ) : (
                                        investment.amount
                                      )}
                                    </div>
                                  </div>
                                  <div className="col-6">
                                    <small className="text-muted">Price/Unit</small>
                                    <div style={{color: investmentColor, fontWeight: 'bold'}}>
                                      ${investment.pricePerUnit?.toFixed(2) || 'N/A'}
                                    </div>
                                  </div>
                                </div>

                                {/* Performance Indicator */}
                                <div className="mb-3">
                                  <div className="d-flex keep-row justify-content-between align-items-center mb-1">
                                    <small className="text-muted">Performance</small>
                                    <small style={{color: performance > 0 ? '#28a745' : '#dc3545'}}>
                                      {performance > 0 ? '+' : ''}{performance.toFixed(2)}%
                                    </small>
                                  </div>
                                  <div className="progress" style={{height: '6px', borderRadius: '10px'}}>
                                    <div 
                                      className="progress-bar"
                                      style={{
                                        width: `${Math.abs(performance) * 5}%`,
                                        backgroundColor: performance > 0 ? '#28a745' : '#dc3545',
                                        borderRadius: '10px',
                                        transition: investmentsAnimations ? 'width 1.5s ease-out' : 'none'
                                      }}
                                    ></div>
                                  </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="d-flex gap-2">
                                  {editIndex === index ? (
                                    <>
                                      <button 
                                        onClick={() => handleSaveInvestment(index)} 
                                        className="btn btn-sm btn-success flex-fill"
                                        style={{borderRadius: '8px'}}
                                      >
                                        <Save size={14} className="icon-gap-sm" /> Save
                                      </button>
                                      <button 
                                        onClick={handleCancelEdit} 
                                        className="btn btn-sm btn-secondary flex-fill"
                                        style={{borderRadius: '8px'}}
                                      >
                                        <X size={14} className="icon-gap-sm" /> Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button 
                                        onClick={() => handleEditInvestment(index)} 
                                        className="btn btn-sm flex-fill"
                                        style={{
                                          backgroundColor: `${investmentColor}20`,
                                          color: investmentColor,
                                          border: `1px solid ${investmentColor}40`,
                                          borderRadius: '8px'
                                        }}
                                      >
                                        <Pencil size={14} className="icon-gap-sm" /> Edit
                                      </button>
                                      <button 
                                        onClick={() => handleRemoveInvestment(index)} 
                                        className="btn btn-sm btn-outline-danger flex-fill"
                                        style={{borderRadius: '8px'}}
                                      >
                                        <Trash2 size={14} className="icon-gap-sm" /> Remove
                                      </button>
                                    </>
                                  )}
                                </div>

                                {/* Expanded Details */}
                                {isSelected && (
                                  <div className="mt-3 p-3 rounded" 
                                       style={{
                                         backgroundColor: `${investmentColor}15`,
                                         border: `1px solid ${investmentColor}40`,
                                         animation: investmentsAnimations ? 'fadeIn 0.3s ease-in' : 'none'
                                       }}>
                                    <h6 style={{color: investmentColor}}><BarChart3 size={18} className="icon-gap" />Investment Analytics</h6>
                                    <div className="row text-center">
                                      <div className="col-4">
                                        <small>Total Return</small><br />
                                        <strong style={{color: performance > 0 ? '#28a745' : '#dc3545'}}>
                                          ${(investment.total_price * performance / 100).toFixed(2)}
                                        </strong>
                                      </div>
                                      <div className="col-4">
                                        <small>Portfolio %</small><br />
                                        <strong style={{color: investmentColor}}>
                                          {((investment.total_price / totalPrice) * 100).toFixed(1)}%
                                        </strong>
                                      </div>
                                      <div className="col-4">
                                        <small>Risk Level</small><br />
                                        <strong style={{color: investmentColor}}>
                                          {Math.abs(performance) > 5 ? 'High' : Math.abs(performance) > 2 ? 'Medium' : 'Low'}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Table View */}
                  {investmentsViewMode === 'table' && (
                    <div className="table-responsive">
                      <table className={`table table-hover ${darkMode ? 'table-dark' : 'table-light'}`} style={{borderRadius: '10px', overflow: 'hidden'}}>
                        <thead>
                          <tr style={{background: darkMode ? '#495057' : '#f8f9fa'}}>
                            <th>Asset</th>
                            <th>Amount</th>
                            <th>Price/Unit</th>
                            <th>Total Value</th>
                            <th>Performance</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {addedInvestments.map((investment, index) => {
                            const investmentColor = getInvestmentColor(investment, index);
                            const performance = getInvestmentPerformance(investment);
                            const performanceInfo = getPerformanceLabel(performance);
                            const isSelected = selectedInvestment?.id === investment.id;
                            
                            return (
                              <tr 
                                key={index}
                                className={isSelected ? 'table-active' : ''}
                                style={{
                                  borderLeft: `4px solid ${investmentColor}`,
                                  cursor: 'pointer',
                                  transition: investmentsAnimations ? 'all 0.3s ease' : 'none',
                                  backgroundColor: isSelected ? `${investmentColor}10` : undefined
                                }}
                                onClick={() => setSelectedInvestment(isSelected ? null : investment)}
                              >
                                <td data-label="Asset">
                                  <div className="d-flex keep-row align-items-center">
                                    <span style={{fontSize: '1.25rem', marginRight: '0.75rem'}}>
                                      {getInvestmentIcon(investment)}
                                    </span>
                                    <div>
                                      <strong style={{color: investmentColor}}>{investment.name}</strong>
                                      <br />
                                      <small className={`badge bg-${performanceInfo.class}`}>
                                        {performanceInfo.icon} {performanceInfo.label}
                                      </small>
                                    </div>
                                  </div>
                                </td>
                                <td data-label="Amount">
                                  {editIndex === index ? (
                                    <input
                                      type="number"
                                      value={editAmount}
                                      onChange={(e) => setEditAmount(e.target.value)}
                                      className={`form-control form-control-sm ${darkMode ? 'bg-dark text-light' : ''}`}
                                      style={{borderColor: investmentColor, maxWidth: '100px'}}
                                    />
                                  ) : (
                                    <strong style={{color: investmentColor}}>{investment.amount}</strong>
                                  )}
                                </td>
                                <td data-label="Price/Unit" style={{color: investmentColor}}>
                                  ${investment.pricePerUnit?.toFixed(2) || 'N/A'}
                                </td>
                                <td data-label="Total Value">
                                  <strong style={{color: investmentColor}}>
                                    {formatCurrency(investment.total_price)}
                                  </strong>
                                </td>
                                <td data-label="Performance">
                                  <div className="d-flex align-items-center">
                                    <span style={{color: performance > 0 ? '#28a745' : '#dc3545', marginRight: '8px'}}>
                                      {performance > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />} {performance.toFixed(2)}%
                                    </span>
                                  </div>
                                </td>
                                <td data-label="Actions">
                                  {editIndex === index ? (
                                    <div className="btn-group">
                                      <button 
                                        onClick={(e) => {e.stopPropagation(); handleSaveInvestment(index);}} 
                                        className="btn btn-sm btn-success"
                                      >
                                        <Save size={14} />
                                      </button>
                                      <button 
                                        onClick={(e) => {e.stopPropagation(); handleCancelEdit();}} 
                                        className="btn btn-sm btn-secondary"
                                      >
                                        <X size={14} />
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="btn-group">
                                      <button 
                                        onClick={(e) => {e.stopPropagation(); handleEditInvestment(index);}} 
                                        className="btn btn-sm"
                                        style={{
                                          backgroundColor: `${investmentColor}20`,
                                          color: investmentColor,
                                          border: `1px solid ${investmentColor}40`
                                        }}
                                      >
                                        <Pencil size={14} />
                                      </button>
                                      <button 
                                        onClick={(e) => {e.stopPropagation(); handleRemoveInvestment(index);}} 
                                        className="btn btn-sm btn-outline-danger"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Portfolio Summary Statistics */}
                  <div className={`summary-strip mt-4 p-3 rounded ${darkMode ? '' : 'bg-light'}`}>
                    <h6 className="mb-3" style={{ 
                        fontSize: '1.2rem', 
                        fontWeight: '700',
                        color: darkMode ? '#e2e8f0' : '#2d3748'
                    }}><Briefcase size={20} className="icon-gap" />Portfolio Summary</h6>
                    <div className="row text-center">
                      <div className="col-md-3">
                        <strong style={{color: '#28a745'}}><Wallet size={16} className="icon-gap" />Total Assets</strong><br />
                        <span style={{color: '#28a745', fontSize: '1.5rem'}}>{addedInvestments.length}</span>
                      </div>
                      <div className="col-md-3">
                        <strong style={{color: '#17a2b8'}}><DollarSign size={16} className="icon-gap" />Portfolio Value</strong><br />
                        <span style={{color: '#17a2b8', fontSize: '1.2rem'}}>
                          {formatCurrency(totalPrice)}
                        </span>
                      </div>
                      <div className="col-md-3">
                        <strong style={{color: '#ffc107'}}><Activity size={16} className="icon-gap" />Avg. Performance</strong><br />
                        <span style={{color: '#ffc107', fontSize: '1.2rem'}}>
                          {addedInvestments.length > 0 ? 
                            (addedInvestments.reduce((sum, inv) => sum + getInvestmentPerformance(inv), 0) / addedInvestments.length).toFixed(2) + '%' : 
                            '0.0%'
                          }
                        </span>
                      </div>
                      <div className="col-md-3">
                        <strong style={{color: '#dc3545'}}><ChartPie size={16} className="icon-gap" />Diversity Score</strong><br />
                        <span style={{color: '#dc3545', fontSize: '1.2rem'}}>
                          {addedInvestments.length > 0 ? Math.min(addedInvestments.length * 20, 100) : 0}%
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
            <br />
            <div className={`table-responsive border border-info section-box p-3 ml-7 ${darkMode ? 'bg-dark' : 'bg-light'}`}>
              <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                <div>
                  <h6 style={{ 
                      fontSize: '1.8rem', 
                      margin: '0 0 10px 0', 
                      textShadow: '2px 2px 4px rgba(0, 0, 0, 0.3)',
                      color: darkMode ? '#e2e8f0' : '#2d3748'
                  }}><Target size={26} className="icon-gap" />Goals Progress</h6>
                  <p style={{ color: 'gray' }}><sup>Interactive Goal Tracking Dashboard</sup></p>
                </div>
                
                <div className="d-flex gap-2 flex-wrap">
                  {/* View Mode Selector */}
                  <div className="btn-group" role="group">
                    <button 
                      type="button" 
                      className={`btn btn-sm ${goalsViewMode === 'cards' ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                      onClick={() => setGoalsViewMode('cards')}
                      title="Card View"
                    >
                      <LayoutGrid size={16} />
                    </button>
                    <button 
                      type="button" 
                      className={`btn btn-sm ${goalsViewMode === 'list' ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                      onClick={() => setGoalsViewMode('list')}
                      title="List View"
                    >
                      <Table size={16} />
                    </button>
                  </div>

                  {/* Goals Chart Toggle */}
                  <button 
                    type="button"
                    className={`btn btn-sm ${showGoalsChart ? 'btn-success' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                    onClick={() => setShowGoalsChart(!showGoalsChart)}
                    title={showGoalsChart ? 'Hide Goals Chart' : 'Show Goals Chart'}
                  >
                    {showGoalsChart ? <BarChart3 size={16} /> : <ChartLine size={16} />}
                  </button>
                  
                  {/* Animation Toggle */}
                  <button 
                    type="button"
                    className={`btn btn-sm ${goalsAnimations ? 'btn-warning' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                    onClick={() => setGoalsAnimations(!goalsAnimations)}
                    title={goalsAnimations ? 'Disable Animations' : 'Enable Animations'}
                  >
                    {goalsAnimations ? <Play size={16} /> : <Pause size={16} />}
                  </button>
                </div>
              </div>

              {/* Goals Chart */}
              {showGoalsChart && goalsProgress.length > 0 && (
                <div className="mb-4" style={{height: '300px', position: 'relative'}}>
                  <Doughnut data={goalsChartData} options={goalsChartOptions} />
                  {selectedGoal && (
                    <div className={`alert ${darkMode ? 'alert-dark' : 'alert-light'} mt-2`} 
                         style={{border: `2px solid ${getGoalColor((selectedGoal.saved / selectedGoal.target) * 100)}`}}>
                      <strong>{getGoalIcon((selectedGoal.saved / selectedGoal.target) * 100)} Selected: {selectedGoal.name}</strong>
                      <br />
                      <small>
                        Progress: {((selectedGoal.saved / selectedGoal.target) * 100).toFixed(1)}% • 
                        Saved: ${selectedGoal.saved.toFixed(2)} • 
                        Target: ${selectedGoal.target.toFixed(2)}
                      </small>
                    </div>
                  )}
                </div>
              )}

              {goalsProgress.length === 0 ? (
                <div className="text-center p-5">
                  <div className="mb-3 text-muted"><Target size={56} /></div>
                  <h5 className="text-muted">No Goals Have Been Added!</h5>
                  <p className="text-muted">Start setting financial goals to track your progress</p>
                  <button 
                    className={`btn ${darkMode ? 'btn-outline-light' : 'btn-outline-primary'}`}
                    onClick={() => navigate('/goals')}
                  >
                    <Plus size={16} className="icon-gap-sm" /> Add Your First Goal
                  </button>
                </div>
              ) : (
                <>
                  {/* Card View */}
                  {goalsViewMode === 'cards' && (
                    <div className="row">
                      {goalsProgress.map((goal, index) => {
                        const progress = (goal.saved / goal.target) * 100;
                        const goalColor = getGoalColor(progress, index);
                        const isSelected = selectedGoal?.id === goal.id;
                        
                        return (
                          <div key={index} className="col-md-6 col-xl-4 mb-4">
                            <div 
                              className={`card h-100 ${darkMode ? 'bg-dark text-light' : 'bg-light'} border-0 shadow-sm`}
                              style={{ 
                                cursor: 'pointer',
                                transition: goalsAnimations ? 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)' : 'none',
                                borderLeft: `5px solid ${goalColor}`,
                                transform: isSelected ? 'scale(1.08) rotate(1deg)' : 'scale(1)',
                                boxShadow: isSelected ? 
                                  `0 12px 35px ${goalColor}40` : 
                                  '0 4px 15px rgba(0,0,0,0.1)',
                                background: isSelected ? 
                                  (darkMode ? `linear-gradient(135deg, #2d3748 0%, ${goalColor}20 100%)` : `linear-gradient(135deg, #f8f9fa 0%, ${goalColor}15 100%)`) :
                                  undefined
                              }}
                              onClick={() => setSelectedGoal(isSelected ? null : goal)}
                              onMouseEnter={(e) => {
                                if (goalsAnimations && !isSelected) {
                                  e.currentTarget.style.transform = 'translateY(-8px) scale(1.02)';
                                  e.currentTarget.style.boxShadow = `0 8px 25px ${goalColor}30`;
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (goalsAnimations) {
                                  e.currentTarget.style.transform = isSelected ? 'scale(1.08) rotate(1deg)' : 'scale(1)';
                                  e.currentTarget.style.boxShadow = isSelected ? 
                                    `0 12px 35px ${goalColor}40` : 
                                    '0 4px 15px rgba(0,0,0,0.1)';
                                }
                              }}
                            >
                              <div className="card-body p-4">
                                <div className="d-flex keep-row justify-content-between align-items-start mb-3">
                                  <div className="flex-grow-1">
                                    <h6 className="card-title mb-1 d-flex keep-row align-items-center" style={{color: goalColor}}>
                                      <span style={{fontSize: '1.25rem', marginRight: '0.6rem'}}>
                                        {getGoalIcon(progress)}
                                      </span>
                                      {goal.name}
                                    </h6>
                                    <small className={`badge ${progress >= 100 ? 'bg-success' : progress >= 50 ? 'bg-warning' : 'bg-danger'}`}>
                                      {getProgressLabel(progress)}
                                    </small>
                                  </div>
                                </div>

                                {/* Circular Progress */}
                                <div className="d-flex justify-content-center mb-3">
                                  {/* flex: 0 0 auto keeps the circle 100px on phones (a global rule would stretch it) */}
                                  <div style={{ width: 100, height: 100, position: 'relative', flex: '0 0 auto' }}>
                                    <CircularProgressbar
                                      value={progress}
                                      strokeWidth={8}
                                      styles={buildStyles({
                                        textColor: darkMode ? 'white' : 'black',
                                        pathColor: goalColor,
                                        trailColor: darkMode ? '#4a5568' : '#e2e8f0',
                                        pathTransitionDuration: goalsAnimations ? 1.5 : 0,
                                        pathTransition: goalsAnimations ? 'stroke-dashoffset 1.5s ease-in-out' : 'none',
                                      })}
                                    />
                                    <div style={{
                                      position: 'absolute',
                                      top: '50%',
                                      left: '50%',
                                      transform: 'translate(-50%, -50%)',
                                      fontSize: '14px',
                                      fontWeight: 'bold',
                                      color: goalColor,
                                    }}>
                                      {progress.toFixed(1)}%
                                    </div>
                                  </div>
                                </div>

                                {/* Goal Details */}
                                <div className="text-center">
                                  <div className="row text-center">
                                    <div className="col-6">
                                      <small className="text-muted">Saved</small>
                                      <div style={{color: goalColor, fontWeight: 'bold'}}>
                                        ${goal.saved.toFixed(2)}
                                      </div>
                                    </div>
                                    <div className="col-6">
                                      <small className="text-muted">Target</small>
                                      <div style={{color: goalColor, fontWeight: 'bold'}}>
                                        ${goal.target.toFixed(2)}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Progress Bar */}
                                <div className="mt-3">
                                  <div className="progress" style={{height: '8px', borderRadius: '10px'}}>
                                    <div 
                                      className="progress-bar"
                                      style={{
                                        width: `${Math.min(progress, 100)}%`,
                                        backgroundColor: goalColor,
                                        borderRadius: '10px',
                                        transition: goalsAnimations ? 'width 2s ease-out' : 'none',
                                        background: `linear-gradient(90deg, ${goalColor} 0%, ${goalColor}80 100%)`
                                      }}
                                    ></div>
                                  </div>
                                  <div className="d-flex keep-row justify-content-between mt-1">
                                    <small style={{color: goalColor}}>
                                      ${(goal.target - goal.saved).toFixed(2)} remaining
                                    </small>
                                    <small style={{color: goalColor}}>
                                      {progress >= 100 ? 'Complete' : `${(100 - progress).toFixed(1)}% to go`}
                                    </small>
                                  </div>
                                </div>

                                {/* Expanded Details */}
                                {isSelected && (
                                  <div className="mt-3 p-3 rounded" 
                                       style={{
                                         backgroundColor: `${goalColor}15`,
                                         border: `1px solid ${goalColor}40`,
                                         animation: goalsAnimations ? 'fadeIn 0.3s ease-in' : 'none'
                                       }}>
                                    <h6 style={{color: goalColor}}><BarChart3 size={18} className="icon-gap" />Goal Analytics</h6>
                                    <div className="row text-center">
                                      <div className="col-4">
                                        <small>Monthly Need</small><br />
                                        <strong style={{color: goalColor}}>
                                          ${((goal.target - goal.saved) / 12).toFixed(2)}
                                        </strong>
                                      </div>
                                      <div className="col-4">
                                        <small>Weekly Need</small><br />
                                        <strong style={{color: goalColor}}>
                                          ${((goal.target - goal.saved) / 52).toFixed(2)}
                                        </strong>
                                      </div>
                                      <div className="col-4">
                                        <small>Daily Need</small><br />
                                        <strong style={{color: goalColor}}>
                                          ${((goal.target - goal.saved) / 365).toFixed(2)}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* List View */}
                  {goalsViewMode === 'list' && (
                    <div className="space-y-3">
                      {goalsProgress.map((goal, index) => {
                        const progress = (goal.saved / goal.target) * 100;
                        const goalColor = getGoalColor(progress, index);
                        const isSelected = selectedGoal?.id === goal.id;
                        
                        return (
                          <div 
                            key={index} 
                            className={`p-4 rounded-lg border ${darkMode ? 'border-secondary' : 'border-light'} mb-3`}
                            style={{
                              backgroundColor: isSelected ? `${goalColor}10` : 'transparent',
                              borderLeft: `5px solid ${goalColor}`,
                              cursor: 'pointer',
                              transition: goalsAnimations ? 'all 0.3s ease' : 'none'
                            }}
                            onClick={() => setSelectedGoal(isSelected ? null : goal)}
                          >
                            <div className="d-flex align-items-center justify-content-between">
                              <div className="d-flex keep-row align-items-center flex-grow-1">
                                <span style={{fontSize: '1.6rem', marginRight: '1rem'}}>
                                  {getGoalIcon(progress)}
                                </span>
                                <div className="flex-grow-1">
                                  <h6 className="mb-1" style={{color: goalColor}}>
                                    {goal.name}
                                  </h6>
                                  <div className="d-flex keep-row align-items-center">
                                    <div className="progress flex-grow-1 me-3" style={{height: '8px'}}>
                                      <div 
                                        className="progress-bar"
                                        style={{
                                          width: `${Math.min(progress, 100)}%`,
                                          backgroundColor: goalColor,
                                          transition: goalsAnimations ? 'width 1.5s ease-out' : 'none'
                                        }}
                                      ></div>
                                    </div>
                                    <small style={{color: goalColor, minWidth: '60px'}}>
                                      {progress.toFixed(1)}%
                                    </small>
                                  </div>
                                </div>
                              </div>
                              <div className="text-end ms-3">
                                <div style={{color: goalColor, fontWeight: 'bold'}}>
                                  ${goal.saved.toFixed(2)} / ${goal.target.toFixed(2)}
                                </div>
                                <small className="text-muted">
                                  ${(goal.target - goal.saved).toFixed(2)} remaining
                                </small>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Summary Statistics */}
                  <div className={`summary-strip mt-4 p-3 rounded ${darkMode ? '' : 'bg-light'}`}>
                    <h6 className="mb-3" style={{ 
                        fontSize: '1.2rem', 
                        fontWeight: '700',
                        color: darkMode ? '#e2e8f0' : '#2d3748'
                    }}><TrendingUp size={20} className="icon-gap" />Goals Summary</h6>
                    <div className="row text-center">
                      <div className="col-md-3">
                        <strong style={{color: '#28a745'}}><Target size={16} className="icon-gap" />Total Goals</strong><br />
                        <span style={{color: '#28a745', fontSize: '1.5rem'}}>{goalsProgress.length}</span>
                      </div>
                      <div className="col-md-3">
                        <strong style={{color: '#17a2b8'}}><CheckCircle2 size={16} className="icon-gap" />Completed</strong><br />
                        <span style={{color: '#17a2b8', fontSize: '1.5rem'}}>
                          {goalsProgress.filter(goal => (goal.saved / goal.target) * 100 >= 100).length}
                        </span>
                      </div>
                      <div className="col-md-3">
                        <strong style={{color: '#ffc107'}}><PiggyBank size={16} className="icon-gap" />Total Saved</strong><br />
                        <span style={{color: '#ffc107', fontSize: '1.2rem'}}>
                          ${totalGoalsSaved.toFixed(2)}
                        </span>
                      </div>
                      <div className="col-md-3">
                        <strong style={{color: '#dc3545'}}><Flag size={16} className="icon-gap" />Total Target</strong><br />
                        <span style={{color: '#dc3545', fontSize: '1.2rem'}}>
                          ${goalsProgress.reduce((sum, goal) => sum + goal.target, 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
                <br />
                <div className={`table-responsive border border-info section-box p-3 ml-7 ${darkMode ? 'bg-dark' : 'bg-light'}`}>
                    <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                        <div>
                            <h6 style={{ 
                                fontSize: '1.8rem', 
                                margin: '0 0 10px 0', 
                                textShadow: '2px 2px 4px rgba(0, 0, 0, 0.3)',
                                color: darkMode ? '#e2e8f0' : '#2d3748'
                            }}><Briefcase size={26} className="icon-gap" />Financial Overview</h6>
                            <p style={{ color: 'gray' }}><sup>Interactive Summary Dashboard</sup></p>
                        </div>
                        
                        <div className="d-flex gap-2">
                            {/* Overview Chart Toggle */}
                            <button 
                                type="button"
                                className={`btn btn-sm ${showOverviewChart ? 'btn-primary' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                                onClick={() => setShowOverviewChart(!showOverviewChart)}
                                title={showOverviewChart ? 'Hide Chart' : 'Show Chart'}
                            >
                                {showOverviewChart ? <BarChart3 size={16} /> : <ChartLine size={16} />}
                            </button>
                            
                            {/* Animation Toggle */}
                            <button 
                                type="button"
                                className={`btn btn-sm ${overviewAnimations ? 'btn-success' : (darkMode ? 'btn-outline-light' : 'btn-outline-dark')}`}
                                onClick={() => setOverviewAnimations(!overviewAnimations)}
                                title={overviewAnimations ? 'Disable Animations' : 'Enable Animations'}
                            >
                                {overviewAnimations ? <Play size={16} /> : <Pause size={16} />}
                            </button>
                        </div>
                    </div>

                    {/* Overview Chart */}
                    {showOverviewChart && (
                        <div className="mb-4" style={{height: '300px', position: 'relative'}}>
                            <Doughnut data={overviewData} options={overviewChartOptions} />
                            {selectedOverviewItem && (
                                <div className={`alert ${darkMode ? 'alert-dark' : 'alert-light'} mt-2`} style={{border: `2px solid ${getOverviewItemColor(selectedOverviewItem)}`}}>
                                    <strong>
                                        {getOverviewItemIcon(selectedOverviewItem)} Selected: {selectedOverviewItem}
                                        {overviewSlices.some(slice => slice.name === selectedOverviewItem) &&
                                            ` (${formatCurrency(overviewSlices.find(slice => slice.name === selectedOverviewItem).value)})`}
                                    </strong>
                                    <br />
                                    <small>Click on different segments to explore each category!</small>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Enhanced Overview Table */}
                    <div className="row">
                        {[
                            { name: 'Balance', value: balance, note: 'All your accounts added up' },
                            { name: 'Investments', value: totalPrice, note: 'Your crypto holdings' },
                            { name: 'Net Worth', value: netWorth, note: 'Balance + Investments' },
                            { name: 'Monthly Budget', value: monthlyBudget, note: hasMonthlyBudget ? 'Set on the Budget page' : 'Not set yet. Add it on the Budget page' },
                            { name: 'Spent This Month', value: spentThisMonth, note: `All time: ${formatCurrency(totalAmount)}`, progress: hasMonthlyBudget ? budgetUsedPercent : undefined },
                            { name: 'Goals Saved', value: totalGoalsSaved, note: totalGoalsTarget > 0 ? `${goalsPercent.toFixed(0)}% of ${formatCurrency(totalGoalsTarget)} in goals` : 'No goals yet', progress: totalGoalsTarget > 0 ? goalsPercent : undefined }
                        ].map((item, index) => (
                            <div key={index} className="col-md-6 col-xl-4 mb-3">
                                <div 
                                    className={`card h-100 ${darkMode ? 'bg-dark text-light' : 'bg-light'} border-0 shadow-sm`}
                                    style={{ 
                                        cursor: 'pointer',
                                        transition: overviewAnimations ? 'all 0.3s ease' : 'none',
                                        borderLeft: `4px solid ${getOverviewItemColor(item.name)}`,
                                        transform: selectedOverviewItem === item.name ? 'scale(1.05)' : 'scale(1)',
                                        boxShadow: selectedOverviewItem === item.name ? 
                                            `0 8px 25px rgba(0,123,255,0.3)` : 
                                            '0 2px 10px rgba(0,0,0,0.1)'
                                    }}
                                    onClick={() => setSelectedOverviewItem(selectedOverviewItem === item.name ? null : item.name)}
                                    onMouseEnter={(e) => {
                                        if (overviewAnimations) {
                                            e.currentTarget.style.transform = 'translateY(-2px)';
                                        }
                                    }}
                                    onMouseLeave={(e) => {
                                        if (overviewAnimations) {
                                            e.currentTarget.style.transform = selectedOverviewItem === item.name ? 'scale(1.05)' : 'scale(1)';
                                        }
                                    }}
                                >
                                    <div className="card-body p-3">
                                        <div className="d-flex keep-row justify-content-between align-items-start">
                                            <div className="flex-grow-1">
                                                <h6 className="card-title mb-1" style={{color: getOverviewItemColor(item.name)}}>
                                                    {getOverviewItemIcon(item.name)} {item.name}
                                                </h6>
                                                <h4 className="mb-1" style={{color: getOverviewItemColor(item.name)}}>
                                                    {formatCurrency(item.value)}
                                                </h4>
                                                <small className={`text-${darkMode ? 'light' : 'muted'}`} style={{ opacity: 0.8 }}>
                                                    {item.note}
                                                </small>
                                            </div>
                                            <div className="text-end">
                                                <div 
                                                    className="rounded-circle d-flex align-items-center justify-content-center"
                                                    style={{
                                                        width: '40px',
                                                        height: '40px',
                                                        backgroundColor: `${getOverviewItemColor(item.name)}20`,
                                                        border: `2px solid ${getOverviewItemColor(item.name)}30`
                                                    }}
                                                >
                                                    <span style={{fontSize: '20px'}}>
                                                        {getOverviewItemIcon(item.name)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        
                                        {/* Progress bar, only where it means something: budget used, goals reached */}
                                        {item.progress !== undefined && (
                                            <div className="mt-2">
                                                <div className="progress" style={{height: '4px'}}>
                                                    <div 
                                                        className="progress-bar"
                                                        style={{
                                                            width: `${item.progress}%`,
                                                            backgroundColor: getOverviewItemColor(item.name),
                                                            transition: overviewAnimations ? 'width 1s ease' : 'none'
                                                        }}
                                                    ></div>
                                                </div>
                                            </div>
                                        )}
                                        
                                        {selectedOverviewItem === item.name && (
                                            <div className="mt-2 p-2 rounded" style={{backgroundColor: `${getOverviewItemColor(item.name)}10`}}>
                                                <small>
                                                    <strong>Details:</strong><br />
                                                    {item.name === 'Balance' && 'Cash, bank and savings from every account on the Balance page'}
                                                    {item.name === 'Investments' && 'Total value of your crypto investments'}
                                                    {item.name === 'Net Worth' && 'What you own: your balance plus your investments. Budgets and goals are plans, so they are not added'}
                                                    {item.name === 'Monthly Budget' && 'How much you plan to spend each month'}
                                                    {item.name === 'Spent This Month' && 'X-penses dated in the current calendar month'}
                                                    {item.name === 'Goals Saved' && 'Money set aside for your goals. It is normally part of your savings, so it is not added to Net Worth'}
                                                </small>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Summary Stats */}
                    <div className={`summary-strip mt-3 p-3 rounded ${darkMode ? '' : 'bg-light'}`}>
                        <div className="row text-center">
                            <div className="col-md-3">
                                <strong style={{color: '#17a2b8'}}><Scale size={16} className="icon-gap" />Net Worth</strong><br />
                                <span style={{color: netWorth >= 0 ? '#28a745' : '#dc3545'}}>{formatCurrency(netWorth)}</span>
                            </div>
                            <div className="col-md-3">
                                <strong style={{color: '#dc3545'}}><Receipt size={16} className="icon-gap" />Spent This Month</strong><br />
                                <span style={{color: '#dc3545'}}>{formatCurrency(spentThisMonth)}</span>
                            </div>
                            <div className="col-md-3">
                                <strong style={{color: '#28a745'}}><Wallet size={16} className="icon-gap" />Left to Spend</strong><br />
                                {hasMonthlyBudget ? (
                                    <span style={{color: leftToSpend >= 0 ? '#28a745' : '#dc3545'}}>
                                        {formatCurrency(leftToSpend)}{leftToSpend < 0 && ' (over budget)'}
                                    </span>
                                ) : (
                                    <span style={{color: '#adb5bd'}}>Set a budget first</span>
                                )}
                            </div>
                            <div className="col-md-3">
                                <strong style={{color: '#ffc107'}}><Percent size={16} className="icon-gap" />Goals Progress</strong><br />
                                <span style={{color: '#ffc107'}}>
                                    {totalGoalsTarget > 0 ? `${goalsPercent.toFixed(1)}%` : 'No goals yet'}
                                </span>
                            </div>
                        </div>
                    </div>
              </div>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;