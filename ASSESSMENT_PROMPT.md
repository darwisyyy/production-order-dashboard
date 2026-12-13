Full Stack Developer Pre-Task 🚀
Welcome! 🎉
Hello, future teammate! 😄 We’re super excited to have you dive into this pre-task as part of your journey to join our awesome team at SuDu AI! This task is designed to showcase your advanced skills in full-stack web development and leadership, using our current tech stack. Don’t worry—it’s challenging yet rewarding, perfect for a senior role shaping our AI-driven ERP platform. Let’s get hacking! 💻
Submission Details 📬
- Deadline: 5 days from receiving this document. ⏰
- Submission Template: Upload your project to a public GitHub repository and share the link with us. Include a README.md with clear instructions on how to set up and run your application. 📂
Submission Method: 📤 Assessment Link (Included in the email)
If you didn't receive the link in the email, use: https://hr.sudu.ai/pretask-submission

Overview
As a Senior Full Stack Developer at SuDu AI, you’ll play a pivotal role in building an AI-driven ERP and MES platform that automates routine operations for manufacturing and enterprise systems. This pre-task is designed to simulate a real-world challenge you might encounter in our startup, testing your ability to architect a scalable feature, implement clean code, and document your decisions for stakeholders. The task focuses on developing a simplified module for an ERP system, emphasizing Vue.js for the frontend, Node.js for the backend, and considerations for scalability, testing, and stakeholder communication.
Task Description
You are tasked with building a Production Order Dashboard for SuDu AI’s ERP platform. This dashboard allows manufacturing managers to view, create, and update production orders ', which are critical to tracking manufacturing tasks. The feature should include a frontend interface, a backend API, and basic database integration, with a focus on clean code, scalability, and documentation.
Requirements
1. Frontend (Vue.js):
  - Build a single-page dashboard using Vue.js (Vue 3 preferred, but Vue 2 is acceptable if justified).
  - Display a list of production orders with columns: Order ID, Product Name, Quantity, Status (e.g., “Pending,” “In Progress,” “Completed”), and Due Date.
  - Include a form to create a new production order with fields for Product Name, Quantity (numeric), and Due Date (date picker).
  - Add a button to update the status of an existing order (e.g., toggle between “Pending” and “In Progress”).
  - Ensure the UI is responsive and follows basic accessibility best practices (e.g., keyboard navigation, ARIA labels).
  - Use Vuex or Pinia for state management to handle order data.
2. Backend (Node.js):
  - Create a RESTful API using Node.js (Express.js recommended) to support the dashboard.
  - Implement the following endpoints:
    - GET /api/orders: Retrieve a list of production orders.
    - POST /api/orders: Create a new production order.
    - PATCH /api/orders/:id: Update the status of an existing order.
  - Include basic input validation (e.g., ensure Quantity is positive, Due Date is valid).
  - Use a lightweight database (e.g., SQLite for simplicity, or MongoDB/PostgreSQL if preferred) to store orders.
  - Implement error handling (e.g., return appropriate HTTP status codes and messages).
3. Testing:
  - Write at least two unit tests for the backend (e.g., testing order creation and validation) using a framework like Jest or Mocha.
  - Optionally, include one frontend test (e.g., rendering the order list) using Vue Test Utils or similar.
  - Explain your testing strategy in the documentation.
4. Scalability and Architecture:
  - Design the system with scalability in mind, considering how it could handle thousands of orders in a production environment.
  - In your documentation, describe how you would extend the system to support microservices or distributed systems (e.g., separating order management into its own service).
5. Documentation:
  - Provide a README with:
    - Setup instructions (e.g., how to run the app locally).
    - A brief explanation of your technical choices (e.g., why you chose a specific database or library).
    - A high-level architecture overview (can be a simple diagram or text description).
    - Your approach to scalability and potential improvements (e.g., caching, load balancing).
    - Any assumptions made during development.
  - Write one paragraph explaining how this feature aligns with SuDu AI’s goal of automating 80% of routine operations, targeting non-technical stakeholders.
6. Optional (Good to Have):
  - Add basic authentication (e.g., JWT-based) to secure the API endpoints.
  - Implement a simple AI-driven feature, like a mock “priority score” for orders based on Quantity and Due Date (e.g., higher quantity and closer due date = higher priority).
  - Deploy the app to a free hosting platform (e.g., Vercel for frontend, Render/Heroku for backend) and provide a live URL.
Deliverables
- A GitHub repository (or similar) containing:
  - Source code for frontend and backend.
  - A README with all required documentation.
  - Any database schema or seed data.
  - Unit tests and testing strategy explanation.
- AI Usage Documentation: In a dedicated section of your README (titled "AI Usage Log"), detail how you used any AI tools (e.g., ChatGPT, Grok, Copilot) during the task. For each instance:
  - List the exact prompt you provided to the AI.
  - Include the full response or relevant output you received from the AI.
  - Explain briefly how you incorporated or modified the AI's output in your work (e.g., "Used for generating initial boilerplate code, then customized for scalability").
Using AI is encouraged for efficiency, but we want to evaluate your ability to apply it thoughtfully and integrate it with your own expertise. If no AI was used, state that explicitly.
- Optional: A live demo URL if deployed.
- Ensure the code is clean, well-structured, and follows best practices (e.g., modular components, consistent naming, error handling).
Time Expectation
- The task should take approximately 4-6 hours. Focus on quality over quantity—prioritize clean code, thoughtful architecture, and clear documentation over excessive features.

Evaluation Criteria
Your submission will be evaluated based on:
1. Code Quality: Clarity, modularity, and adherence to best practices (e.g., DRY, SOLID principles).
2. Functionality: Does the dashboard meet all functional requirements (list, create, update)?
3. Scalability: Evidence of forward-thinking design for larger datasets or distributed systems.
4. Testing: Quality and coverage of unit tests, plus a clear testing strategy.
5. Documentation: Clarity and completeness, especially for stakeholder communication and AI usage.
6. Leadership and Ownership: Demonstrated ability to make and justify technical decisions, as expected of a senior developer shaping SuDu AI’s architecture.
7. Bonus: Implementation of optional features (auth, AI, deployment) or creative solutions that align with SuDu AI’s mission.
Submission Instructions
- Push your code to a public GitHub repository (or share a private repo with [your contact]).
- Include a README with all required documentation.
- If you deploy the app, provide the live URL in the README.
- Submit the repository link within 5 days of receiving this task.
Notes
- You may use any open-source libraries or tools, but justify their use in your documentation.
- If you make assumptions (e.g., about data formats or user roles), explain them clearly.
- For the database, SQLite is recommended for simplicity, but feel free to use MongoDB, PostgreSQL, or another database if you prefer—just document your choice.
- Focus on delivering a functional prototype that showcases your skills as a senior developer, balancing technical excellence with practical time management.
