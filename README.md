# 💸 BudgetIQ — Smart Budget Tracker

An intelligent, AI-powered personal finance assistant. BudgetIQ goes beyond simple expense tracking by offering future balance predictions, what-if simulations for large purchases, group expense splitting, and a dedicated AI Chatbot for financial and travel advice.

## ✨ Key Features

* 📊 **Dashboard & Analytics:** Visual breakdowns of your income and expenses using interactive charts.
* 🧠 **AI Insights:** Predictive analytics that forecast your end-of-month balance and analyze your weekend vs. weekday spending habits.
* 🔮 **What-If Simulator:** Test the impact of large purchases on your savings and safety net *before* you spend your money.
* 🤖 **AI Advisor:** A dedicated chatbot that provides personalized financial advice and estimates costs for trips (flights, trains, etc.) based on your current balance.
* 🏠 **Split Expenses:** Easily manage shared costs with flatmates or friends. Includes an automatic "who owes whom" settlement calculator.
* 🎯 **Goal Tracking:** Set savings targets (e.g., "New Laptop", "Emergency Fund") and track your progress.
* 🚨 **Safety Alerts:** Real-time warnings if a transaction pushes you below your custom minimum safety threshold.

## 🛠️ Tech Stack

**Frontend:**
* HTML5, CSS3, Vanilla JavaScript
* [Chart.js](https://www.chartjs.org/) for data visualization
* Modern UI with glassmorphism and animated blobs

**Backend:**
* [Node.js](https://nodejs.org/)
* [Express.js](https://expressjs.com/) for REST API endpoints
* Lightweight local JSON database (`db.json`) for fast and easy setup without external database configuration

## 🚀 Installation & Setup

Follow these steps to run the application locally on your machine.

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed on your system.

### 1. Clone the repository
```bash
git clone [https://github.com/rockers2232/Smart-Budget-Tracker.git](https://github.com/rockers2232/Smart-Budget-Tracker.git)
cd Smart-Budget-Tracker
2. Install Backend Dependencies
Initialize npm and install the required packages:

Bash
npm init -y
npm install express cors uuid
3. Start the Backend Server
Run the Node.js server to handle API requests and database operations:

Bash
node server.js
The server will start running on http://localhost:5000.

4. Launch the Frontend
Simply open the index.html file in your preferred web browser.
(For the best experience, use a local server extension like Live Server in VS Code).

💡 How to Use
Create an Account: Open the app and sign up. Set your starting balance and your "Minimum Safety" threshold.

Add Records: Log your daily expenses and incoming money in the "Add Record" tab.

Check Insights: Let the AI analyze your data over a few days to see predictions on your end-of-month balance.

Split Bills: Going on a trip or living with roommates? Create a group in the "Split Expense" tab to easily divide costs.

Ask the AI: Head over to the "AI Advisor" tab to ask for travel estimates (e.g., "How much for a trip to Goa by flight?") or money-saving tips.

🤝 Contributing
Contributions, issues, and feature requests are welcome!
Feel free to check the issues page if you want to contribute.

Designed & Developed by rockers2232
