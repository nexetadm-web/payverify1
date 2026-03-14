# Instructions: Running Auto Payment Verification System

Since `npm` and `node` are not currently installed/recognized on your machine, you will need to set them up before running this code.

### Step 1: Install Node.js
Download and install Node.js from the official site: https://nodejs.org/ (LTS version is recommended). Let it add itself to your system `PATH`.
Restart your terminal / command prompt after installation.

### Step 2: Ensure MySQL is Running
You need a local MySQL server (like XAMPP or MySQL Server). 
Start the MySQL service.
By default, the app expects:
- Host: `127.0.0.1`
- User: `root`
- Password: `(empty)`

*(If your credentials differ, open the `.env` file in the project folder and update them).*

### Step 3: Install Dependencies
Open your Command Prompt (or VS Code Terminal), navigate to `C:\Users\Haris Laptops\Desktop\Payment Verify`, and run:
`npm install`

### Step 4: Initialize the Database
Run the following script to create the DB and required tables (it also creates the default Admin user):
`npm run init-db`

### Step 5: Start the Server
Run the application server:
`npm start`

### Step 6: Access the Application
- **Student Submission Portal**: `http://localhost:3000`
- **Admin Login Portal**: `http://localhost:3000/admin`
  - Default Username: `admin`
  - Default Password: `admin123`

---

### Understanding the Flow

**1. Student Flow**
- Students go to `http://localhost:3000`
- They fill out Name, ID, Course, amount, method, and **most importantly**, the exact **Transaction ID (TID)**.
- Can optionally upload a screenshot.
- Upon submission, payment sits in the DB marked as "Pending Verification".

**2. Admin Manual Verification**
- Admin logs in to the dashboard at `http://localhost:3000/admin`.
- Can see all pending payments.
- Admin can review the image by clicking "IMG", verify it, or reject it using the action buttons.

**3. Admin Auto-Verification (CSV)**
- Admin exports their official bank statement or mobile wallet statement (Easypaisa/Jazzcash) as a CSV file.
- Clicks `Upload Bank CSV (Auto-Match)` on the dashboard.
- The system will read the CSV, locate any column resembling `transaction_id`, and automatically search the database.
- Any "Pending Verification" payments containing matching TIDs will instantly be marked as "Verified", saving hours of manual labor!
