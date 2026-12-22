// The skills library: one name per skill, every common way of writing it, and what it belongs to.
// It lets the app see that "MS Excel" and "Microsoft Excel" are the same thing without asking the AI.
//
// How to read a line:   Name = other words, other words < Parent
//   ^Word      only matches with this exact capital letter ("Excel", not "excel in your role")
//   =word      another name for exactly the same thing ("k8s" is Kubernetes)
//   < Parent   this skill IS a kind of the parent, so having it proves the parent (PostgreSQL proves SQL)
//
// Words after "Name =" are the same topic, not always the same claim: "processed invoices" is about
// accounts payable, but the app never swaps one for the other by itself. Only true other names are
// swapped: plain spelling differences and initials (found by sameName) and words marked with "=".
// Two different products never share a line.

export type SkillKind = "tool" | "method" | "domain" | "soft" | "language";

interface GroupInfo {
  label: string;
  kind: SkillKind;
  list: string;
}

export const GROUPS = {
  bi: {
    label: "BI and Dashboards",
    kind: "tool",
    list: `
Power BI = powerbi, microsoft power bi, ms power bi, power bi desktop, power bi service, pbi
Tableau = tableau desktop, tableau public, tableau server
Looker
Looker Studio = google data studio, data studio, google looker studio
Qlik
Qlik Sense = =qliksense < Qlik
QlikView < Qlik
DAX = data analysis expressions
Power Query = powerquery, m language
Power Pivot = powerpivot
SSRS = sql server reporting services
SSAS = sql server analysis services
MicroStrategy
Cognos = ibm cognos, cognos analytics
SAP BusinessObjects = businessobjects, business objects, sap bo
Domo
Sisense
Metabase
Apache Superset = superset
Grafana
Alteryx = alteryx designer
KNIME
Dashboards = dashboard, dashboarding, dashboard design, dashboard development, interactive dashboards
Data visualization = data visualisation, data viz, visualizations, visualisations, visualization, visualisation`,
  },
  analysis: {
    label: "Data Analysis",
    kind: "method",
    list: `
Data analysis = data analytics, analyzing data, analysing data, analyze data, analyse data, analyzed data, analysed data, data analyst
Data cleaning = data cleansing, cleaning data, cleaned data, data scrubbing, data preparation, data wrangling
Data collection = data gathering, collecting data, collected data, data acquisition
Data entry = entering data, entered data
Data quality = data accuracy, data integrity, data validation, validating data, validated data
Data modelling = data modeling, data models, data model
Data mining
Data governance
Data management = database management, managing data
Data migration
Exploratory data analysis = eda
Reporting = reports, report preparation, management reporting, business reporting, operational reporting
Business intelligence = ^BI, bi reporting
KPI tracking = kpis, kpi, key performance indicators, kpi reporting, performance metrics
Ad hoc reporting = ad hoc reports, ad hoc analysis, ad hoc requests
Trend analysis = analyzing trends, analysing trends, analyzed trends, analysed trends, trends analysis, identify trends, identified trends
Customer analytics = customer analysis, customer segmentation, customer insights
Cohort analysis
Root cause analysis = root cause, rca, root causes
Quantitative analysis = quantitative research, quantitative skills
Qualitative analysis = qualitative research
Survey design = surveys, questionnaire design, questionnaires
Web scraping = data scraping
Transaction analysis = transaction data, transactional data`,
  },
  stats: {
    label: "Statistics and Modelling",
    kind: "method",
    list: `
Statistics = statistical analysis, statistical methods, statistical modelling, statistical modeling, statistical techniques
Regression = regression analysis, linear regression, logistic regression < Statistics
Hypothesis testing < Statistics
A/B testing = ab testing, split testing, experimentation
Forecasting = forecasts, demand forecasting, sales forecasting
Time series = time series analysis, time series forecasting, arima
Predictive modelling = predictive modeling, predictive analytics, predictive models
Optimization = optimisation, linear programming, operations research
Simulation = monte carlo, monte carlo simulation
Clustering = k means, segmentation analysis
Econometrics
Probability
SPSS = ibm spss
Stata = ^Stata
SAS = ^SAS, sas programming, base sas
EViews
Minitab
MATLAB`,
  },
  db: {
    label: "Databases",
    kind: "tool",
    list: `
SQL = sql queries, sql querying, structured query language
PostgreSQL = =postgres < SQL
MySQL < SQL
SQL Server = microsoft sql server, =ms sql, =mssql, ms sql server < SQL
T-SQL = =transact sql < SQL
PL/SQL < SQL
Oracle Database = =oracle db, oracle sql < SQL
SQLite < SQL
Microsoft Access = ms access < Databases
MongoDB
NoSQL = =no sql, nosql databases
Redis
Cassandra
DynamoDB
Elasticsearch = elastic search
Firebase
Supabase
Databases = relational databases, relational database, database, rdbms
Database design = schema design, entity relationship diagrams
Query optimization = query optimisation, query tuning, performance tuning
Stored procedures`,
  },
  code: {
    label: "Programming",
    kind: "tool",
    list: `
Python = python programming, python scripting, python3
R = ^R, r programming, r studio, rstudio, r language
Java = java programming
JavaScript = java script, ecmascript, es6
TypeScript
C++
C# = =c sharp
C programming = c language
Go = =golang, go language, go programming
Rust = ^Rust
Kotlin
Swift = ^Swift, swiftui
PHP
Ruby = ruby on rails
Scala
Perl
Julia = ^Julia
VBA = visual basic, excel vba, excel macros, macros
Bash = shell scripting, bash scripting, unix shell
PowerShell
Dart
pandas = python pandas < Python
NumPy < Python
Matplotlib < Python
Seaborn < Python
Plotly = plotly dash < Python
SciPy < Python
Jupyter = jupyter notebook, jupyter notebooks, jupyterlab
Streamlit < Python
ggplot2 = ggplot < R
tidyverse = dplyr < R
Object-oriented programming = oop, object oriented design
Data structures = data structures and algorithms, algorithms
Scripting = automation scripts
Git = version control, source control
GitHub < Git
GitLab < Git
Bitbucket < Git`,
  },
  ml: {
    label: "Machine Learning and AI",
    kind: "method",
    list: `
Machine learning = ^ML, ml models, machine learning models, supervised learning, unsupervised learning
Deep learning = neural networks, neural network < Machine learning
scikit-learn = =sklearn < Machine learning, Python
TensorFlow < Machine learning
PyTorch < Machine learning
Keras < Machine learning
XGBoost = gradient boosting < Machine learning
LightGBM < Machine learning
Random forest = decision trees < Machine learning
Natural language processing = nlp, text mining, text analytics
Computer vision = image recognition, object detection
OpenCV < Computer vision
Generative AI = =genai, =gen ai, =generative artificial intelligence
Large language models = llm, llms
Prompt engineering = prompt design
LangChain
Hugging Face = huggingface
Recommendation systems = recommender systems
Feature engineering
Model deployment = model serving, mlops
Artificial intelligence = ^AI, ai solutions, ai tools
ChatGPT
Microsoft Copilot = copilot
OpenAI API = openai`,
  },
  dataeng: {
    label: "Data Engineering",
    kind: "tool",
    list: `
ETL = elt, extract transform load, etl pipelines, etl processes
Data pipelines = data pipeline, pipeline development
Data warehousing = =data warehouse, =data warehouses, dwh, data mart, data marts
Data lakes = data lake, lakehouse
BigQuery = google bigquery < SQL
Snowflake
Amazon Redshift = redshift < SQL, AWS
Databricks
Apache Spark = ^Spark, spark sql
PySpark < Apache Spark, Python
Hadoop = hdfs, mapreduce
Apache Hive = hiveql
Apache Kafka = kafka
Apache Airflow = airflow
dbt = data build tool
Azure Data Factory = adf < Azure
Azure Synapse = synapse analytics < Azure
SSIS = sql server integration services
Informatica = informatica powercenter
Talend
Fivetran
Dimensional modelling = dimensional modeling, star schema, snowflake schema
Data architecture
Big data`,
  },
  cloud: {
    label: "Cloud and DevOps",
    kind: "tool",
    list: `
AWS = amazon web services
Azure = microsoft azure, ms azure
Google Cloud = =gcp, =google cloud platform
AWS Lambda < AWS
Amazon S3 = =aws s3 < AWS
Amazon EC2 = =ec2, =aws ec2 < AWS
Cloud computing = cloud services, cloud infrastructure, cloud platforms
Docker
Containers = containerization, containerisation
Kubernetes = =k8s
Terraform < Infrastructure as code
Infrastructure as code = iac
Ansible
Jenkins
CI/CD = continuous integration, continuous delivery, continuous deployment
GitHub Actions
DevOps
Linux = unix
Ubuntu < Linux
Red Hat < Linux
Nginx
Prometheus
Datadog
Splunk
Vercel
Netlify
Serverless
Microservices = microservice architecture
Site reliability = site reliability engineering, sre
Virtualization = virtualisation
VMware < Virtualization
Hyper-V < Virtualization`,
  },
  web: {
    label: "Web and App Development",
    kind: "tool",
    list: `
HTML = =html5
CSS = =css3
Sass = =scss < CSS
React = ^React, =react.js, =reactjs < JavaScript
Next.js = =nextjs < React, JavaScript
Vue.js = =vue, =vuejs < JavaScript
Angular = angularjs, angular.js < JavaScript
Node.js = =nodejs, =node js < JavaScript
Express.js = =expressjs < Node.js, JavaScript
Django < Python
Flask = ^Flask < Python
FastAPI < Python
Spring Boot = spring framework < Java
.NET = =dotnet, asp.net, .net core, net core
Laravel < PHP
Tailwind CSS = =tailwindcss, =tailwind < CSS
Bootstrap = ^Bootstrap < CSS
jQuery < JavaScript
REST APIs = =rest api, =restful api, =restful apis, restful services
API integration = api development, api integrations, apis
GraphQL
WordPress
Shopify
Webflow
Wix
React Native < React, JavaScript
Flutter
Android development = android studio, android sdk
iOS development = xcode
Web development = website development, front end development, frontend development, front end, frontend
Back end development = backend development, backend, back end
Full stack development = full stack, fullstack
Responsive design
Web accessibility = wcag
Low code = no code
Power Apps = =powerapps < Low code
Power Platform < Low code
Power Automate = =microsoft flow
Process automation = workflow automation, automation, automating processes, automated processes
RPA = robotic process automation
UiPath < RPA
Automation Anywhere < RPA
Blue Prism < RPA
Zapier
n8n
Software development = software engineering, application development
System design = software architecture, systems design
Debugging = troubleshooting code, bug fixing`,
  },
  test: {
    label: "Testing",
    kind: "method",
    list: `
Quality assurance testing = qa testing, software testing, qa engineer
Test cases = test case design, test plans, test scripts, test planning
Test automation = automated testing, automation testing
Selenium < Test automation
Cypress = ^Cypress
Playwright
Postman = ^Postman
JUnit
Unit testing = unit tests
Regression testing
Performance testing = load testing
JMeter < Performance testing
UAT = user acceptance testing, acceptance testing
Bug tracking = defect tracking, defect management`,
  },
  security: {
    label: "Cyber Security",
    kind: "method",
    list: `
Cybersecurity = cyber security, information security, infosec, it security
Network security = firewalls, firewall
SIEM = security information and event management
Penetration testing = pen testing, ethical hacking
Vulnerability assessment = vulnerability management, vulnerability scanning
Incident response = security incidents
Identity and access management = =iam, access control, access management
Active Directory
ISO 27001 = =iso27001
NIST = nist framework
SOC operations = security operations center, security operations centre, soc analyst
Encryption = cryptography
Threat analysis = threat intelligence, threat modelling, threat modeling
Data protection = data privacy
GDPR < Data protection
PDPL < Data protection`,
  },
  it: {
    label: "IT Support",
    kind: "method",
    list: `
Technical support = it support, tech support, desktop support, helpdesk, help desk, service desk
Troubleshooting = technical troubleshooting, problem diagnosis
Networking = tcp ip, lan, wan, network administration, dns, dhcp, vpn
System administration = sysadmin, systems administration, windows server
Hardware support = hardware installation, hardware maintenance
Ticketing systems = ticketing system, ticketing
ServiceNow
Jira Service Management
ITIL = itil framework, it service management, itsm
IT asset management
Microsoft 365 administration = office 365 administration
Software installation = system setup, installing software
System implementation = systems implementation, software implementation, system rollout`,
  },
  office: {
    label: "Office Tools",
    kind: "tool",
    list: `
Excel = ^Excel, microsoft excel, ms excel, advanced excel, excel skills
Pivot tables = pivot table, pivottables
VLOOKUP
XLOOKUP
INDEX MATCH
PowerPoint = microsoft powerpoint, ms powerpoint, =power point
Word = ^Word, microsoft word, ms word
Outlook = ^Outlook, microsoft outlook, ms outlook
Microsoft Office = ms office, =microsoft office suite, =ms office suite, =microsoft suite, =ms suite, office suite, microsoft 365, office 365
Microsoft Teams = ms teams
SharePoint = microsoft sharepoint, share point
OneNote
Microsoft Visio = ms visio, visio
Microsoft Project = ms project
Google Sheets = google spreadsheets
Google Docs
Google Slides
Google Workspace = =g suite, =gsuite, google suite
Spreadsheets = spreadsheet
Zoom = ^Zoom
Slack = ^Slack
Notion = ^Notion
Airtable
Adobe Acrobat = pdf editing
Typing = typing speed, words per minute`,
  },
  finance: {
    label: "Finance",
    kind: "method",
    list: `
Financial analysis = analyzing financial data, analysing financial data, financial data analysis, analysis of financial statements
Financial modelling = financial modeling, financial models, three statement model
Financial reporting = financial reports, financial statements preparation, preparing financial statements
Financial statements = financial statement analysis, balance sheet, income statement, balance sheets
Financial planning = fp&a, financial planning and analysis
Budgeting = budgets, budget preparation, budget management, budget tracking, budget
Cash flow analysis = cash flow, cash flow management, cash flow forecasting, cash flows
Variance analysis = variances, budget variance
Cost analysis = cost control, cost management, cost reduction, cost reports
Profitability analysis = p&l, profit and loss, margin analysis
Ratio analysis = financial ratios
Valuation = company valuation, business valuation, dcf, discounted cash flow
Corporate finance
Treasury = treasury management, treasury operations, liquidity management
Feasibility studies = feasibility study, feasibility analysis
Scenario analysis = sensitivity analysis, what if analysis
Pricing = pricing analysis, pricing strategy
Working capital = working capital management
Fundraising = capital raising, investor relations`,
  },
  accounting: {
    label: "Accounting",
    kind: "method",
    list: `
Accounting = accountancy, accounting principles, bookkeeping
Accounts payable = invoice processing, processing invoices, processed invoices, supplier invoices, vendor invoices
Accounts receivable = collections, debt collection
Invoicing = billing, invoices, invoice
General ledger = ledger, gl accounts
Journal entries = journal entry
Reconciliation = account reconciliation, reconciliations, reconciling accounts, reconciled accounts
Bank reconciliation = bank reconciliations < Reconciliation
Month-end close = month end closing, month end, period close, year end close, year end closing, month end reporting
IFRS = international financial reporting standards
GAAP = us gaap
VAT = value added tax, vat returns, vat filing
Tax = taxation, tax returns, tax compliance, tax preparation, corporate tax
Payroll = payroll processing, wps
Petty cash = petty cash handling
Fixed assets = fixed asset register, depreciation
Expense management = expense reports, expense claims, expenses
Audit support = audit preparation, audit schedules`,
  },
  banking: {
    label: "Banking and Payments",
    kind: "domain",
    list: `
Banking = banking operations, commercial banking, banking sector, bank operations
Retail banking < Banking
Corporate banking < Banking
Islamic banking = islamic finance, sharia compliant, shariah compliant, murabaha, sukuk
Credit analysis = credit assessment, credit risk assessment, credit analyst, creditworthiness, credit evaluation
Loan processing = loans, lending, loan origination, loan applications, mortgages
Credit cards = card operations, card services, card issuing
Payments = payment processing, digital payments, payment systems, payment gateway, payment gateways
SWIFT payments = ^SWIFT, swift transfers, iso 20022, remittance, remittances, wire transfers
Payment reconciliation = settlement, settlements < Reconciliation
Trade finance = letters of credit, letter of credit, bank guarantees
Fintech = financial technology
Open banking
E-wallets = =e wallet, digital wallets, mobile wallet, digital wallet
Core banking systems = =core banking
Temenos = temenos t24, t24 < Core banking systems
Finacle < Core banking systems
Teller operations = teller, cash handling, cashier
Account opening = customer onboarding, client onboarding, onboarding customers
Financial services = financial sector, financial institutions
Cryptocurrency = crypto, digital assets, virtual assets, bitcoin
Blockchain = smart contracts, web3, solidity, distributed ledger
Insurance = insurance claims, underwriting, takaful, claims processing, actuarial`,
  },
  markets: {
    label: "Investments",
    kind: "domain",
    list: `
Investment analysis = investment research, investment analyst, investment evaluation
Portfolio management = portfolio analysis, asset allocation
Equity research = stock analysis, equity analysis
Fixed income = bonds, bond analysis
Capital markets = financial markets, stock market, securities
Asset management = wealth management, fund management
Private equity = venture capital
Due diligence
Mergers and acquisitions = m&a
Derivatives = options and futures
Forex = foreign exchange, fx trading
Trading = trade execution, brokerage
Bloomberg = bloomberg terminal
Refinitiv Eikon = =eikon, =reuters eikon, refinitiv
Capital IQ = =s&p capital iq
Economic research = macroeconomic analysis, economic analysis, economics
Real estate = property management, real estate analysis, property valuation`,
  },
  risk: {
    label: "Risk",
    kind: "method",
    list: `
Risk management = managing risk, risk mitigation, enterprise risk management
Risk assessment = risk analysis, assessing risk, risk assessments, risk evaluation
Credit risk
Market risk
Operational risk
Liquidity risk
Basel III = basel, basel framework
Stress testing
Fraud detection = fraud prevention, fraud analysis, fraud monitoring, anti fraud
Business continuity = disaster recovery, business continuity planning, bcp
Internal controls = =internal control, control testing
SOX`,
  },
  compliance: {
    label: "Compliance and Audit",
    kind: "method",
    list: `
Compliance = regulatory compliance, compliance monitoring, compliance checks
AML = anti money laundering, anti money laundering compliance, cft, aml compliance, aml cft
KYC = know your customer, customer due diligence, cdd, enhanced due diligence, edd
Transaction monitoring = suspicious transactions, suspicious activity
Sanctions screening = sanctions, pep screening, name screening
Regulatory reporting = regulatory requirements, regulatory submissions, cbb regulations, cbb rulebook, central bank regulations
Internal audit = auditing, audits, audit, internal audits
External audit = statutory audit, financial audit
Audit planning = audit plans, audit planning and execution
Policies and procedures = policy development, standard operating procedures, sops, sop, procedures documentation
Corporate governance = governance
FATCA = crs reporting`,
  },
  erp: {
    label: "ERP and Accounting Software",
    kind: "tool",
    list: `
SAP = ^SAP, sap erp, sap s 4hana, s 4hana, sap hana < ERP systems
SAP FICO < SAP
SAP MM < SAP
Oracle ERP = oracle fusion, oracle financials, oracle ebs, oracle e business suite < ERP systems
NetSuite = =oracle netsuite < ERP systems
Microsoft Dynamics = dynamics 365, microsoft dynamics 365, dynamics ax, dynamics nav, business central < ERP systems
Odoo < ERP systems
Sage = ^Sage, sage 50, sage 300
QuickBooks = quick books
Xero
Zoho Books
Tally = ^Tally, tally erp, tallyprime
Focus ERP = focus software
Workday = ^Workday
ERP systems = =erp, =erp system, enterprise resource planning
Ariba = sap ariba
Coupa`,
  },
  crm: {
    label: "CRM and Service Tools",
    kind: "tool",
    list: `
Salesforce = =salesforce crm < CRM systems
HubSpot = =hub spot < CRM systems
Zoho CRM = zoho < CRM systems
Pipedrive < CRM systems
Freshdesk = freshworks
Zendesk
Intercom = ^Intercom
CRM systems = =crm, =crm system, =crm software, customer relationship management
LinkedIn Sales Navigator = sales navigator
Apollo = ^Apollo, apollo.io`,
  },
  sales: {
    label: "Sales and Business Development",
    kind: "method",
    list: `
Sales = selling, sales experience, direct sales, retail sales
Business development = new business, business growth
Lead generation = generating leads, generated leads, prospecting, lead qualification
Account management = key account management, managing accounts, key accounts, client accounts
Client relationships = client relationship management, relationship management, customer relationships, relationship building, client relations, building relationships
Negotiation = negotiating, negotiated, negotiations, contract negotiation
Cold calling = cold calls, outbound calls, telesales, telemarketing
B2B sales = b2b
B2C sales = b2c
Sales presentations = pitching, sales pitch, pitch decks, pitch deck, client presentations, product demos
Sales reporting = sales reports, sales analysis, sales data
Sales targets = meeting targets, sales quota, quotas, exceeding targets
Pipeline management = sales pipeline, pipeline tracking
Upselling = cross selling, upsell
Tendering = tenders, rfp, rfps, rfq, bid management, bid preparation, proposals, proposal writing, proposal
Partnerships = partnership development, strategic partnerships, partner management
Market expansion = go to market, market entry
Channel sales = distributor management, distribution channels
After-sales service = after sales`,
  },
  service: {
    label: "Customer Service",
    kind: "method",
    list: `
Customer service = customer support, customer care, client service, client services, client support, customer assistance, guest service
Customer satisfaction = csat, nps, net promoter score, customer experience, client satisfaction
Customer success = client success, customer retention, client retention
Complaint handling = resolving complaints, resolved complaints, complaints, issue resolution, complaint resolution
Call center = call centre, contact center, contact centre, inbound calls
Handling enquiries = customer enquiries, customer inquiries, client inquiries, client enquiries, inquiries, enquiries, customer queries
Live chat = chat support, email support
SLA management = service level agreements, slas, sla
Front desk = reception, receptionist, front office
Needs assessment = client needs, customer needs, understanding client needs`,
  },
  marketing: {
    label: "Marketing",
    kind: "method",
    list: `
Marketing = marketing activities, marketing support
Digital marketing = online marketing
Social media = social media marketing, social media management, instagram, tiktok, facebook, linkedin marketing
SEO = search engine optimization, =search engine optimisation
SEM = search engine marketing, ppc, pay per click, paid search
Google Ads = =google adwords, =adwords < SEM
Meta Ads = =facebook ads, meta ads manager, instagram ads, paid social
Google Analytics = =ga4, =google analytics 4
Google Tag Manager = gtm
Email marketing = email campaigns, newsletters
Mailchimp < Email marketing
Klaviyo < Email marketing
Marketing campaigns = campaign management, campaigns, campaign planning, promotional campaigns, campaign
Brand management = branding, brand awareness, brand strategy, brand identity
Market research = market analysis, market studies, market intelligence, market trends, market data
Competitor analysis = competitive analysis, competitor research, benchmarking, competitor benchmarking
Marketing strategy = marketing plans, marketing planning, marketing plan
Performance marketing = growth marketing, conversion optimization, conversion rate optimization, roas
Trade marketing = retail marketing, pos materials, merchandising, visual merchandising, in store promotions
Product marketing = product positioning
Influencer marketing = influencers
Event marketing = brand activations, exhibitions, trade shows, activations
Public relations = ^PR, media relations, press releases
Advertising = media buying, media planning
Marketing analytics = campaign analysis, marketing reports, campaign performance
Semrush < SEO
Ahrefs < SEO
Hootsuite
Sprout Social
Consumer behaviour = consumer behavior, consumer insights`,
  },
  content: {
    label: "Content and Writing",
    kind: "method",
    list: `
Content creation = content development, creating content, created content, content production
Copywriting = copy writing, copywriter
Content writing = article writing, blog writing, blogs, articles
Content strategy = content management, content planning, content calendar, content calendars, editorial calendar
Editing = proofreading, copy editing
Technical writing = technical documentation, user manuals, user guides
Translation = translating, translated, localization, localisation
Journalism = news writing, reporting news
Internal communications = corporate communications, corporate communication, communications strategy
Video production = video editing, videography, video content
Photography = photo editing
Storytelling
Scriptwriting = script writing
CMS = content management system, content management systems
Report writing = writing reports, wrote reports`,
  },
  design: {
    label: "Design",
    kind: "tool",
    list: `
Figma
Adobe Photoshop = photoshop
Adobe Illustrator = ^Illustrator
Adobe InDesign = =indesign
Adobe XD
Adobe Premiere Pro = premiere pro
Adobe After Effects = after effects
Adobe Creative Suite = =adobe creative cloud, =creative cloud, =adobe suite
Canva
Sketch = ^Sketch
CapCut
Blender = ^Blender
UX design = user experience, user experience design, ux
UI design = user interface, user interface design, ui
Wireframing = wireframes, wireframe
Prototyping = prototypes, prototype
User research = usability testing, user interviews, user testing
Design systems = design system
Graphic design = visual design
Motion graphics = animation
Interior design
3D modelling = 3d modeling, 3d design
Presentation design = slide design, slide decks, presentations design`,
  },
  product: {
    label: "Product",
    kind: "method",
    list: `
Product management = product manager, product owner, product ownership
Product strategy = product vision
Roadmapping = product roadmap, roadmaps, roadmap
Product development = new product development, npd
User stories = user story, acceptance criteria
Backlog management = product backlog, backlog prioritization, backlog grooming, backlog
Product analytics
Mixpanel < Product analytics
Amplitude < Product analytics
Hotjar
Product launch = product launches, launching products, launched products
Feature prioritization = prioritisation frameworks, moscow method, rice scoring
Customer journey = customer journey mapping, journey mapping, user journeys`,
  },
  pm: {
    label: "Project Management",
    kind: "method",
    list: `
Project management = managing projects, managed projects, project manager
Project coordination = coordinating projects, coordinated projects, project support, project coordinator
Project planning = project plans, project plan, project schedules, project scheduling
Agile = agile methodologies, agile methodology, agile environment
Scrum = scrum master, sprint planning, sprints < Agile
Kanban < Agile
Waterfall
PRINCE2
PMP = project management professional
Jira = =atlassian jira
Confluence = atlassian confluence
Asana
Trello
Monday.com = =monday com
ClickUp = click up
Primavera = primavera p6
Gantt charts = gantt chart, gantt
Milestone tracking = project tracking, tracking milestones, progress reports, progress tracking, status reports
Stakeholder management = stakeholder engagement, stakeholder communication, managing stakeholders, stakeholder relations, stakeholders
Resource planning = resource allocation, resource management
Change management = managing change, organizational change
Risk registers = risk register, project risk
PMO = project management office
Budget control = project budgets, project budget
Project documentation = project reports, project files
Meeting coordination = meeting minutes, minutes of meetings, minute taking, action items`,
  },
  ba: {
    label: "Business Analysis",
    kind: "method",
    list: `
Business analysis = business analyst
Requirements gathering = requirements elicitation, requirement gathering, gathering requirements, gathered requirements, business requirements, requirements analysis
BRD = business requirements document, business requirements documents, functional specifications, functional requirements, frd
Process mapping = process maps, process flows, workflow mapping, process documentation, flowcharts, business process mapping
BPMN
UML
Gap analysis = fit gap analysis
Process improvement = process improvements, improving processes, improved processes, business process improvement, process optimization, process optimisation, process enhancement
Business process re-engineering = process re engineering, process reengineering, bpr
Use cases = use case, functional testing
Cost-benefit analysis = cost benefit
Business cases = business case, business case development
SWOT analysis = swot, pestle
Digital transformation = digitization, digitisation, digitalization, digitalisation
Systems analysis = system analysis, systems analyst
Solution design = solution architecture
Data-driven decision making = data driven decisions, data driven decision making, data driven insights, actionable insights
Problem analysis = analytical thinking, analytical skills, analytical`,
  },
  ops: {
    label: "Operations",
    kind: "method",
    list: `
Operations management = business operations, operations, daily operations, day to day operations, operational support
Workflow management = workflows, workflow
Performance monitoring = performance tracking, monitoring performance, tracking performance
Performance reporting = performance reports, operational reports, daily reports, weekly reports, monthly reports
Scheduling = schedules, shift scheduling, rostering
Back office operations = back office
Vendor coordination = vendor communication, supplier coordination, vendor relations
Facilities management = facility management
Capacity planning = workforce planning, manpower planning
Process compliance = operational compliance
Service delivery = service management
Lean = lean methodology, lean manufacturing
Six Sigma = lean six sigma, green belt, black belt
Continuous improvement = kaizen
Event management = event planning, event coordination, organizing events, organising events, organized events, organised events, events
Travel coordination = travel arrangements`,
  },
  supply: {
    label: "Supply Chain and Procurement",
    kind: "method",
    list: `
Supply chain = supply chain management, scm
Procurement = purchasing, sourcing, procure to pay, p2p, buying
Purchase orders = purchase order, purchase requisitions
Supplier management = vendor management, supplier relationship management, supplier relations, supplier evaluation, vendor evaluation
Strategic sourcing = category management
Inventory management = inventory control, stock control, stock management, inventory, inventory tracking
Warehouse management = warehousing, warehouse operations, wms, warehouse
Logistics = logistics coordination, transportation, freight, freight forwarding
Import and export = customs clearance, customs, import export, incoterms
Demand planning = demand forecasting and planning, supply planning
Order management = order processing, order fulfilment, order fulfillment, processing orders
Fleet management = route planning, last mile delivery
Contract management = contract administration, contracts
Spend analysis = cost savings, spend reports
Material planning = mrp, materials management`,
  },
  hr: {
    label: "Human Resources",
    kind: "method",
    list: `
Human resources = ^HR, hr operations, hr administration
Recruitment = recruiting, talent acquisition, sourcing candidates, headhunting
Interviewing candidates = candidate screening, screening cvs, cv screening, conducting interviews, screening resumes, screening candidates
Onboarding = employee onboarding, new hire onboarding, induction
Employee relations = employee engagement, staff engagement
Training and development = learning and development, l&d, training programs, training programmes, employee training, staff training
Performance management = performance reviews, appraisals, performance appraisals
Compensation and benefits = benefits administration, compensation
HRIS = hr systems, hrms
SuccessFactors = =sap successfactors < HRIS
BambooHR < HRIS
Labour law = labor law, employment law, bahrain labour law, labour regulations
HR analytics = people analytics, hr reporting, hr reports
Employee records = personnel files, employee files
Organizational development = organisational development, talent management, succession planning
Applicant tracking systems = =applicant tracking system
Taleo < Applicant tracking systems`,
  },
  admin: {
    label: "Administration",
    kind: "method",
    list: `
Administrative support = administration, administrative tasks, administrative duties, office administration, clerical, admin support, administrative assistance
Office management = office operations, office manager
Calendar management = diary management, managing calendars, appointment scheduling, scheduling appointments, scheduling meetings
Filing = document filing, records management, record keeping, recordkeeping, maintaining records, archiving
Documentation = document control, document management, document preparation, preparing documents
Correspondence = business correspondence, email correspondence, emails
Executive support = executive assistance, personal assistant, executive assistant
Preparing presentations = presentation preparation, prepared presentations
Office supplies = ordering supplies
Visitor management = greeting visitors, welcoming visitors
Government relations = pro services, government transactions, lmra, sijilat`,
  },
  research: {
    label: "Research",
    kind: "method",
    list: `
Research = conducting research, conducted research, research skills, desk research, research projects
Academic research = scientific research, research papers, research paper
Literature review = literature reviews
Industry research = sector research, industry analysis, sector analysis, industry trends
Case studies = case study
Interviewing = interviews with stakeholders, expert interviews
Focus groups
Research reports = research report, whitepapers, white papers, policy briefs, policy research
Data synthesis = synthesizing findings, summarizing findings, summarising findings, presenting findings, presented findings
Laboratory techniques = lab work, laboratory, lab techniques
Grant writing = grant proposals, funding proposals`,
  },
  strategy: {
    label: "Strategy and Consulting",
    kind: "method",
    list: `
Strategy = strategic planning, business strategy, corporate strategy, strategic initiatives, strategy development
Consulting = management consulting, advisory, consultancy, client advisory
Business planning = business plans, business plan
Business model design = business model canvas, business models
OKRs = okr, objectives and key results, balanced scorecard
Market sizing = tam sam som
Entrepreneurship = startup, startups, start up, start ups
Innovation = innovation management, design thinking
Economic development = public policy
Program management = =programme management`,
  },
  engineering: {
    label: "Engineering",
    kind: "method",
    list: `
AutoCAD = auto cad
SolidWorks = solid works
Revit = autodesk revit
BIM = building information modelling, building information modeling
CATIA
ANSYS
GIS = ^GIS, geographic information systems
ArcGIS < GIS
QGIS < GIS
PLC programming = plc
SCADA
Mechanical engineering = mechanical design
Electrical engineering = electrical design, electrical systems
Civil engineering = structural engineering, structural design
Chemical engineering = process engineering
Industrial engineering
Maintenance = preventive maintenance, equipment maintenance, predictive maintenance
Site supervision = site inspection, site inspections, construction supervision
Quantity surveying = bill of quantities, boq, cost estimation, quantity surveyor
Construction management = construction projects
Oil and gas = petroleum, refinery, upstream, downstream
Renewable energy = solar energy, solar pv, wind energy
HVAC
Manufacturing = production planning, production line, manufacturing operations
Internet of Things = iot, embedded systems
Arduino
Raspberry Pi
Robotics`,
  },
  quality: {
    label: "Quality and Safety",
    kind: "method",
    list: `
Quality control = quality checks, quality inspection, qc
Quality assurance = quality management, ^QA, qa qc, quality standards
ISO 9001 = =iso9001, iso standards
Health and safety = hse, occupational health and safety, ohs, safety procedures, workplace safety
NEBOSH
IOSH
OSHA
First aid = cpr
Risk inspections = safety inspections, safety audits
HACCP < Food safety
Food safety
Environmental compliance = iso 14001`,
  },
  legal: {
    label: "Legal",
    kind: "method",
    list: `
Legal research = case law research
Contract drafting = drafting contracts, drafted contracts, contract review, reviewing contracts
Corporate law = commercial law, company law
Litigation = court filings
Legal documentation = legal documents, legal drafting
Intellectual property = trademarks, patents
Paralegal support = legal support, legal assistant`,
  },
  education: {
    label: "Teaching and Training",
    kind: "method",
    list: `
Teaching = classroom teaching, tutoring, tutor, teaching assistant
Lesson planning = lesson plans
Curriculum development = curriculum design, course design, instructional design
Classroom management
Training delivery = delivering training, delivered training, workshops, facilitating workshops, workshop facilitation, training sessions
Mentoring = coaching, mentored, coached
Student support = student advising, academic advising, student affairs, student services
E-learning = =elearning, online learning, lms
Moodle
Blackboard = ^Blackboard
Assessment design = grading, exam preparation`,
  },
  health: {
    label: "Healthcare",
    kind: "domain",
    list: `
Healthcare = health care, medical field, hospital
Patient care = patient support, patient services, patient safety
Medical records = electronic health records, ehr, emr
Medical terminology = medical coding, icd 10
Clinical research = clinical trials
Pharmacy = pharmaceutical, pharmaceuticals, pharma
Public health = epidemiology
Nursing = registered nurse
Mental health = counselling, counseling
Medical sales = medical representative, medical devices`,
  },
  hospitality: {
    label: "Retail and Hospitality",
    kind: "domain",
    list: `
Retail = retail operations, store operations, retail industry
FMCG = consumer goods, fast moving consumer goods, cpg
E-commerce = ecommerce, online store, online sales, amazon marketplace
Point of sale = ^POS, pos systems, pos system, cash register
Hospitality = hotel, hotels, hotel operations, guest relations
Food and beverage = f&b, restaurant, restaurants, barista
Tourism = travel industry, travel agency, airline, aviation
Store management = shop management, store manager
Reservations = bookings, booking systems
Amadeus
Opera PMS
Telecom = telecommunications, telco`,
  },
  esg: {
    label: "Sustainability",
    kind: "domain",
    list: `
ESG = environmental social and governance, esg reporting
Sustainability = sustainable development, sustainability reporting, sdgs
Carbon accounting = carbon footprint, ghg emissions, emissions reporting, net zero
Corporate social responsibility = csr
Waste management = recycling
Impact measurement = impact assessment, monitoring and evaluation, m&e
Nonprofit = non profit, ngo, charity`,
  },
  soft: {
    label: "Soft Skills",
    kind: "soft",
    list: `
Communication = communication skills, verbal communication, written communication, communicator, interpersonal skills, interpersonal, written and verbal communication
Teamwork = team player, collaboration, collaborative, collaborating, cross functional, cross functional teams, cross functional collaboration
Leadership = leadership skills, team leadership, leading teams, led teams, team management, people management
Problem solving = problem solver, problem solving skills, solving problems
Critical thinking = logical thinking
Attention to detail = detail oriented, detail orientated, accuracy, meticulous
Time management = prioritization, prioritisation, prioritizing, meeting deadlines, multitasking, multi tasking, tight deadlines
Organization = organisation skills, organizational skills, organisational skills, organized, organised
Adaptability = flexibility, adaptable, flexible, fast learner, quick learner, fast paced
Presentation skills = presentations, presenting, public speaking, presentation, presented
Creativity = creative, creative thinking
Decision making = sound judgement, sound judgment
Initiative = proactive, self motivated, self starter, self driven
Customer focus = customer oriented, client focused, customer centric
Emotional intelligence = empathy
Work ethic = reliability, dependable, reliable
Conflict resolution = conflict management
Integrity = confidentiality, professionalism, discretion`,
  },
  spoken: {
    label: "Languages",
    kind: "language",
    list: `
English = fluent english, english language
Arabic = fluent arabic, arabic language, native arabic
Hindi
Urdu
French = french language
Spanish = spanish language
German = german language
Tagalog = filipino
Malayalam
Farsi = persian
Mandarin = chinese
Russian
Turkish
Portuguese
Italian
Bengali
Tamil`,
  },
} satisfies Record<string, GroupInfo>;

export type GroupId = keyof typeof GROUPS;

export interface Skill {
  name: string;
  group: GroupId;
  kind: SkillKind;
  /** Every way it can be written, the name first. */
  forms: string[];
  /** The forms that are just another name for it, so one can stand in for the other. */
  names: string[];
  /** Skills this one proves. */
  proves: string[];
}

/** Text as matching words: "CI/CD" and "ci cd" read the same. */
export interface Word {
  raw: string;
  low: string;
  start: number;
  end: number;
}
export function wordsOf(text: string): Word[] {
  const out: Word[] = [];
  const re = /\.?[\p{L}\p{N}][\p{L}\p{N}+#&.'’]*/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    // Drop punctuation at the end: "Excel." is Excel, "Node.js" keeps its dot.
    const raw = m[0].replace(/[.'’&]+$/, "").replace(/['’]s$/, "");
    if (raw) out.push({ raw, low: raw.toLowerCase(), start: m.index, end: m.index + raw.length });
  }
  return out;
}
const keyOf = (s: string) =>
  wordsOf(s)
    .map((w) => w.low)
    .join(" ");

// Words around a name that don't change what it is: "Microsoft Excel" is Excel.
const BRANDS = new Set("microsoft ms google amazon apache adobe ibm autodesk atlassian the programming language software framework methodology skills".split(" "));
const squash = (t: string) =>
  keyOf(t)
    .split(" ")
    .filter((w) => !BRANDS.has(w))
    .map((w) => w.replace(/is(e|ed|ing|ation|ations)$/, "iz$1").replace(/lling\b/, "ling").replace(/our\b/, "or").replace(/s$/, ""))
    .join("");
const initials = (t: string) =>
  keyOf(t)
    .split(" ")
    .filter((w) => !/^(and|of|the|to|for)$/.test(w))
    .map((w) => w[0])
    .join("");
/** True when two names differ only in spelling, brand or initials. */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [squash(a), squash(b)];
  if (x && x === y) return true;
  const short = (s: string, long: string) => /^[A-Za-z&]{2,6}s?$/.test(s.trim()) && long.trim().includes(" ") && [s.toLowerCase(), s.toLowerCase().replace(/s$/, "")].includes(initials(long));
  return short(a, b) || short(b, a);
}

export const SKILLS: Skill[] = [];
/** Named products inside groups that are mostly methods, and general ideas inside groups that are mostly products. */
const PRODUCTS = new Set(
  "SPSS|Stata|SAS|EViews|Minitab|MATLAB|scikit-learn|TensorFlow|PyTorch|Keras|XGBoost|LightGBM|OpenCV|LangChain|Hugging Face|ChatGPT|Microsoft Copilot|OpenAI API|Selenium|Cypress|Playwright|Postman|JUnit|JMeter|ServiceNow|Jira Service Management|Active Directory|Temenos|Finacle|Bloomberg|Refinitiv Eikon|Capital IQ|Google Ads|Meta Ads|Google Analytics|Google Tag Manager|Mailchimp|Klaviyo|Semrush|Ahrefs|Hootsuite|Sprout Social|Mixpanel|Amplitude|Hotjar|Jira|Confluence|Asana|Trello|Monday.com|ClickUp|Primavera|SuccessFactors|BambooHR|Taleo|AutoCAD|SolidWorks|Revit|CATIA|ANSYS|ArcGIS|QGIS|Arduino|Raspberry Pi|Moodle|Blackboard|Amadeus|Opera PMS".split("|"),
);
const IDEAS = new Set(
  "Dashboards|Data visualization|NoSQL|Databases|Database design|Query optimization|Stored procedures|Object-oriented programming|Data structures|Scripting|ETL|Data pipelines|Data warehousing|Data lakes|Dimensional modelling|Data architecture|Big data|Cloud computing|Containers|Infrastructure as code|CI/CD|DevOps|Serverless|Microservices|Site reliability|Virtualization|REST APIs|API integration|Android development|iOS development|Web development|Back end development|Full stack development|Responsive design|Web accessibility|Low code|Process automation|RPA|Software development|System design|Debugging|Spreadsheets|Typing|ERP systems|CRM systems|UX design|UI design|Wireframing|Prototyping|User research|Design systems|Graphic design|Motion graphics|Interior design|3D modelling|Presentation design".split("|"),
);
const byName = new Map<string, Skill>();
/** spelling → skill, plus the exact capitals it needs, if any. */
const forms = new Map<string, { skill: Skill; exact?: string }[]>();
let longest = 1;

for (const [group, info] of Object.entries(GROUPS) as [GroupId, GroupInfo][]) {
  for (const line of info.list.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const [left, parents = ""] = t.split(" < ");
    const [name, others = ""] = left.split(" = ").map((x) => x.trim());
    const list = others.split(",").map((x) => x.trim()).filter(Boolean);
    // A name that needs its capital ("Excel") lists itself with ^, so the plain form isn't added.
    const needsCase = list.includes(`^${name}`);
    const all = [...(needsCase ? [] : [name]), ...list].map((f) => f.replace(/^=/, ""));
    const clean = (f: string) => f.replace(/^[\^=]/, "");
    const skill: Skill = {
      name,
      group,
      kind: PRODUCTS.has(name) ? "tool" : IDEAS.has(name) ? "method" : info.kind,
      forms: Array.from(new Set([name, ...list.map(clean)])),
      names: Array.from(new Set([name, ...list.filter((f) => f.startsWith("=") || sameName(name, clean(f))).map(clean)])),
      proves: parents.split(",").map((x) => x.trim()).filter(Boolean),
    };
    SKILLS.push(skill);
    byName.set(name.toLowerCase(), skill);
    for (const f of all) {
      const exact = f.startsWith("^") ? f.slice(1) : undefined;
      const k = keyOf(exact ?? f);
      longest = Math.max(longest, k.split(" ").length);
      const cur = forms.get(k) ?? [];
      // Exact-capital spellings are tried first, so "SWIFT" and "Swift" stay apart.
      if (exact) cur.unshift({ skill, exact });
      else cur.push({ skill });
      forms.set(k, cur);
    }
  }
}

export const skillByName = (name: string): Skill | undefined => byName.get(name.toLowerCase());

export interface Found {
  skill: Skill;
  /** As written in the text. */
  text: string;
  start: number;
  end: number;
}

/** Every library skill in a text, longest spelling first, never overlapping. */
export function findSkills(text: string): Found[] {
  const ws = wordsOf(text);
  const out: Found[] = [];
  let i = 0;
  while (i < ws.length) {
    let hit: Found | null = null;
    let used = 1;
    for (let n = Math.min(longest, ws.length - i); n >= 1 && !hit; n--) {
      const part = ws.slice(i, i + n);
      // A skill never runs across a sentence, a comma or a separator.
      if (n > 1 && /[,;:|()\n]|[.!?]\s/.test(text.slice(part[0].start, part[n - 1].end))) continue;
      const options = forms.get(part.map((w) => w.low).join(" "));
      if (!options) continue;
      const raw = text.slice(part[0].start, part[n - 1].end);
      const o = options.find((x) => !x.exact || x.exact === raw);
      if (!o) continue;
      // "Excel in a fast-paced role" is not the program.
      if (o.skill.name === "Excel" && raw === "Excel" && /^\s+(in|at)\s+(a|an|the|this|your|our|every)\b/i.test(text.slice(part[n - 1].end))) continue;
      hit = { skill: o.skill, text: raw, start: part[0].start, end: part[n - 1].end };
      used = n;
    }
    if (hit) out.push(hit);
    i += used;
  }
  return out;
}

/** The library skill for one item in a skills list, or null when the library doesn't know it. */
export function matchSkill(item: string): Skill | null {
  const k = keyOf(item.replace(/\([^)]*\)/g, " "));
  const options = forms.get(k);
  if (options) return (options.find((o) => o.exact === item.trim()) ?? options.find((o) => !o.exact) ?? options[0]).skill;
  return null;
}

/** A skill and everything it proves: pandas → pandas, Python. */
export function provenBy(skill: Skill): Skill[] {
  const out = new Map<string, Skill>();
  const add = (s: Skill | undefined) => {
    if (!s || out.has(s.name)) return;
    out.set(s.name, s);
    s.proves.forEach((p) => add(skillByName(p)));
  };
  add(skill);
  return Array.from(out.values());
}
