// Role families: what each kind of job looks for, how its skills are grouped on a CV, and which
// part of a CV to put first. A job post is matched to one of these in code (see readJob in tailor.ts).

import type { GroupId } from "./skills";

export interface Family {
  id: string;
  name: string;
  /** Matches the job title. */
  title: RegExp;
  /** Library groups that belong to this work, most telling first. */
  groups: GroupId[];
  /** How skills are grouped on the CV: heading → library groups. */
  sheet: [string, GroupId[]][];
  /** What the person wants to do, used in the last line of the summary. Must read well after "to", with no commas. */
  goal: string;
  /** Projects can go above experience when they fit the job better. */
  projectsFirst?: boolean;
}

const OFFICE: [string, GroupId[]] = ["Tools", ["office", "erp", "crm", "bi", "design"]];
const DATA: [string, GroupId[]] = ["Data and Analysis", ["analysis", "bi", "db", "stats", "code"]];
const BUSINESS: [string, GroupId[]] = ["Business", ["ba", "strategy", "ops", "pm", "finance"]];

export const FAMILIES: Family[] = [
  {
    id: "data",
    name: "Data analysis",
    title: /\b(data analyst|data analytics|analytics|reporting analyst|insights? analyst|data (?:specialist|associate|officer|intern|trainee)|data and reporting|mis (?:analyst|officer|executive))\b/i,
    groups: ["analysis", "bi", "db", "stats", "code", "office"],
    sheet: [["Data Analysis", ["analysis", "stats", "research"]], ["BI and Dashboards", ["bi"]], ["Programming and Databases", ["db", "code", "dataeng", "ml"]], ["Business Tools", ["office", "erp", "crm"]], BUSINESS],
    goal: "turn data into clear reports that support better decisions",
    projectsFirst: true,
  },
  {
    id: "bi",
    name: "Business intelligence",
    title: /\b(business intelligence|bi (?:analyst|developer|engineer|consultant|specialist|intern)|power bi|tableau)\b/i,
    groups: ["bi", "db", "dataeng", "analysis", "code"],
    sheet: [["BI and Dashboards", ["bi"]], ["Databases and Data", ["db", "dataeng", "code"]], ["Analysis", ["analysis", "stats"]], ["Business Tools", ["office", "erp", "crm"]], BUSINESS],
    goal: "build dashboards and data models that people use every day",
    projectsFirst: true,
  },
  {
    id: "science",
    name: "Data science and AI",
    title: /\b(data scien|machine learning|ml engineer|ai (?:engineer|specialist|intern|analyst|developer|trainee|lead)|artificial intelligence|deep learning|nlp|quantitative (?:analyst|researcher))\b/i,
    groups: ["ml", "stats", "code", "dataeng", "db", "cloud"],
    sheet: [["Machine Learning and Statistics", ["ml", "stats"]], ["Programming", ["code", "web"]], ["Data and Cloud", ["db", "dataeng", "cloud"]], ["Analysis and BI", ["analysis", "bi"]], OFFICE],
    goal: "build models that solve real business problems",
    projectsFirst: true,
  },
  {
    id: "dataeng",
    name: "Data engineering",
    title: /\b(data engineer|etl developer|database (?:administrator|developer|engineer)|dba|analytics engineer|data architect|data warehouse)\b/i,
    groups: ["dataeng", "db", "code", "cloud"],
    sheet: [["Data Engineering", ["dataeng", "db"]], ["Programming", ["code"]], ["Cloud and DevOps", ["cloud"]], ["Analysis and BI", ["analysis", "bi", "ml", "stats"]], OFFICE],
    goal: "build reliable data pipelines that teams can trust",
    projectsFirst: true,
  },
  {
    id: "ba",
    name: "Business analysis",
    title: /\b(business (?:systems )?analyst|systems? analyst|process analyst|functional (?:analyst|consultant)|business process|requirements analyst|digital transformation|process improvement)\b/i,
    groups: ["ba", "analysis", "pm", "product", "bi", "ops"],
    sheet: [["Business Analysis", ["ba", "product", "strategy"]], ["Data and Reporting", ["analysis", "bi", "db", "stats", "code"]], ["Project Work", ["pm", "ops", "test"]], ["Tools", ["office", "erp", "crm", "design"]]],
    goal: "improve how work gets done",
  },
  {
    id: "finance",
    name: "Finance",
    title: /\b(financ(?:e|ial)|fp&a|treasury|budget|cost (?:analyst|controller|accountant)|controller)\b/i,
    groups: ["finance", "accounting", "markets", "analysis", "erp", "office"],
    sheet: [["Finance", ["finance", "accounting", "markets", "banking"]], ["Data and Reporting", ["analysis", "bi", "db", "stats", "code"]], ["Tools", ["office", "erp"]], ["Risk and Compliance", ["risk", "compliance"]]],
    goal: "give managers accurate numbers they can act on",
  },
  {
    id: "accounting",
    name: "Accounting",
    title: /\b(account(?:ant|ing|s (?:assistant|payable|receivable|officer|executive|clerk))|bookkeep|payroll|tax)\b/i,
    groups: ["accounting", "finance", "erp", "office", "compliance"],
    sheet: [["Accounting", ["accounting", "finance"]], ["Tools", ["erp", "office"]], ["Reporting and Analysis", ["analysis", "bi", "db"]], ["Controls and Compliance", ["compliance", "risk"]]],
    goal: "keep accurate books and close every month on time",
  },
  {
    id: "banking",
    name: "Banking and payments",
    title: /\b(bank(?:ing|er)?|credit|loan|payments?|card (?:operations|services)|teller|branch|trade finance|fintech|settlements?|islamic)\b/i,
    groups: ["banking", "risk", "finance", "compliance", "service", "analysis"],
    sheet: [["Banking and Finance", ["banking", "finance", "accounting", "markets"]], ["Risk and Compliance", ["risk", "compliance"]], ["Data and Reporting", ["analysis", "bi", "db", "stats", "code"]], ["Client Work", ["service", "sales"]], OFFICE],
    goal: "support safe and accurate banking services",
  },
  {
    id: "risk",
    name: "Risk",
    title: /\b(risk|fraud|actuar|underwrit)/i,
    groups: ["risk", "compliance", "banking", "stats", "analysis", "finance"],
    sheet: [["Risk", ["risk", "compliance", "banking"]], ["Data and Statistics", ["analysis", "stats", "bi", "db", "code", "ml"]], ["Finance", ["finance", "accounting", "markets"]], OFFICE],
    goal: "spot problems early and keep decisions well informed",
  },
  {
    id: "compliance",
    name: "Compliance and audit",
    title: /\b(compliance|audit(?:or)?|aml|kyc|financial crime|regulatory|governance|internal control)\b/i,
    groups: ["compliance", "risk", "banking", "accounting", "legal"],
    sheet: [["Compliance and Audit", ["compliance", "risk", "legal", "quality"]], ["Finance and Banking", ["banking", "finance", "accounting", "markets"]], ["Data and Reporting", ["analysis", "bi", "db", "stats", "code"]], OFFICE],
    goal: "protect the business with careful checks",
  },
  {
    id: "investment",
    name: "Investments and research",
    title: /\b(invest(?:ment|or)|equity|portfolio|asset management|wealth|private equity|venture|research analyst|economist|valuation|m&a|capital markets|trader|trading)\b/i,
    groups: ["markets", "finance", "research", "analysis", "stats"],
    sheet: [["Investment and Finance", ["markets", "finance", "accounting", "banking"]], ["Research and Analysis", ["research", "analysis", "stats", "strategy"]], ["Tools", ["office", "bi", "db", "code", "erp"]], ["Risk and Compliance", ["risk", "compliance"]]],
    goal: "support investment decisions with solid research",
  },
  {
    id: "strategy",
    name: "Strategy and consulting",
    title: /\b(strateg|consult(?:ant|ing)|advisory|corporate development|transformation|policy)\b/i,
    groups: ["strategy", "research", "ba", "finance", "analysis", "pm"],
    sheet: [["Strategy and Research", ["strategy", "research", "ba", "marketing"]], ["Analysis", ["analysis", "stats", "finance", "bi", "db", "code"]], ["Project Work", ["pm", "ops"]], ["Tools", ["office", "design", "crm", "erp"]]],
    goal: "help clients make clear decisions based on evidence",
  },
  {
    id: "operations",
    name: "Operations",
    title: /\b(operations?|back office|process(?:ing)? (?:officer|executive|associate)|service delivery|logistics coordinator|dispatch)\b/i,
    groups: ["ops", "supply", "ba", "admin", "office", "analysis"],
    sheet: [["Operations", ["ops", "supply", "admin", "quality"]], ["Process and Projects", ["ba", "pm"]], ["Data and Reporting", ["analysis", "bi", "db", "finance", "accounting"]], ["Tools", ["office", "erp", "crm"]], ["Client Work", ["service"]]],
    goal: "keep daily work accurate and on time",
  },
  {
    id: "project",
    name: "Project management",
    title: /\b(project|programme|program (?:manager|coordinator|officer|assistant)|pmo|scrum|delivery manager|planner)\b/i,
    groups: ["pm", "ops", "ba", "product", "office"],
    sheet: [["Project Management", ["pm", "ops", "product"]], ["Business Analysis", ["ba", "strategy"]], ["Data and Reporting", ["analysis", "bi", "finance", "db"]], ["Tools", ["office", "erp", "crm", "design"]]],
    goal: "deliver projects on time with clear plans and updates",
  },
  {
    id: "product",
    name: "Product",
    title: /\b(product (?:manager|owner|analyst|associate|specialist|lead|intern|operations))\b/i,
    groups: ["product", "ba", "design", "analysis", "pm"],
    sheet: [["Product", ["product", "ba", "strategy"]], ["Data and Research", ["analysis", "research", "stats", "bi", "db", "code"]], ["Delivery and Design", ["pm", "design", "test", "web"]], OFFICE],
    goal: "build useful products guided by data and feedback",
    projectsFirst: true,
  },
  {
    id: "supply",
    name: "Supply chain and procurement",
    title: /\b(supply|procure|purchas|buyer|sourcing|logistics|inventory|warehouse|import|export|material|stock|category (?:manager|executive))/i,
    groups: ["supply", "ops", "erp", "finance", "analysis", "office"],
    sheet: [["Supply Chain and Procurement", ["supply", "ops", "quality"]], ["Data and Reporting", ["analysis", "bi", "db", "finance", "accounting"]], ["Tools", ["erp", "office"]], ["Projects and Process", ["pm", "ba"]]],
    goal: "get the right goods at the right cost and time",
  },
  {
    id: "sales",
    name: "Sales and business development",
    title: /\b(sales|business development|account (?:manager|executive)|relationship (?:manager|officer|executive)|key account|partnerships?|commercial|bd (?:executive|manager|associate)|pre-?sales)\b/i,
    groups: ["sales", "crm", "marketing", "service", "strategy"],
    sheet: [["Sales and Business Development", ["sales", "strategy"]], ["Client Work", ["service"]], ["Market and Data", ["marketing", "research", "analysis", "bi", "finance"]], ["Tools", ["crm", "office", "erp", "design"]]],
    goal: "build lasting client relationships and grow revenue",
  },
  {
    id: "service",
    name: "Customer service and success",
    title: /\b(customer|client|call cent(?:er|re)|contact cent(?:er|re)|support (?:agent|executive|officer|specialist|representative)|guest|front desk|receptionist|help ?desk agent)\b/i,
    groups: ["service", "crm", "sales", "admin", "hospitality"],
    sheet: [["Client Service", ["service", "sales", "hospitality"]], ["Tools", ["crm", "office", "erp"]], ["Administration", ["admin", "ops"]], ["Reporting", ["analysis", "bi", "finance"]]],
    goal: "give customers quick and friendly help",
  },
  {
    id: "marketing",
    name: "Marketing",
    title: /\b(marketing|brand|social media|seo|digital (?:specialist|executive|media)|campaign|growth|e-?commerce|merchandis)/i,
    groups: ["marketing", "content", "design", "analysis", "crm"],
    sheet: [["Marketing", ["marketing", "sales", "strategy"]], ["Content and Design", ["content", "design"]], ["Data and Research", ["analysis", "research", "stats", "bi"]], ["Tools", ["crm", "office", "web"]]],
    goal: "run campaigns that reach the right people and can be measured",
  },
  {
    id: "content",
    name: "Content and communications",
    title: /\b(content|copywriter|writer|editor|communications?|public relations|pr (?:officer|executive|specialist)|journalist|media|translator)\b/i,
    groups: ["content", "marketing", "design", "research"],
    sheet: [["Writing and Content", ["content"]], ["Marketing and Media", ["marketing", "design"]], ["Research", ["research", "analysis"]], ["Tools", ["office", "web", "crm"]]],
    goal: "write clear content that people understand and act on",
    projectsFirst: true,
  },
  {
    id: "design",
    name: "Design",
    title: /\b(design(?:er)?|ux|ui|creative|illustrator|animator|video|photograph)/i,
    groups: ["design", "web", "content", "product"],
    sheet: [["Design", ["design"]], ["Research and Product", ["product", "research", "ba"]], ["Web and Content", ["web", "content", "marketing"]], ["Tools", ["office", "pm"]]],
    goal: "design simple products that are easy to use",
    projectsFirst: true,
  },
  {
    id: "software",
    name: "Software development",
    title: /\b(software|developer|programmer|full[- ]?stack|front[- ]?end|back[- ]?end|web (?:developer|engineer)|mobile (?:developer|engineer)|android|ios|application (?:developer|engineer)|qa (?:engineer|tester|analyst)|test (?:engineer|analyst)|software tester)\b/i,
    groups: ["web", "code", "db", "cloud", "test"],
    sheet: [["Languages", ["code"]], ["Frameworks and Web", ["web", "design"]], ["Databases and Cloud", ["db", "cloud", "dataeng"]], ["Testing and Delivery", ["test", "pm"]], ["Data and AI", ["ml", "analysis", "bi", "stats"]], ["Other Tools", ["office", "security", "it"]]],
    goal: "build reliable software that is easy to use and maintain",
    projectsFirst: true,
  },
  {
    id: "it",
    name: "IT, cloud and cyber security",
    title: /\b(it (?:support|specialist|officer|technician|administrator|intern|trainee|assistant|analyst|manager|engineer)|information technology|system(?:s)? (?:administrator|engineer|support)|network|cyber|security (?:analyst|engineer|specialist)|cloud|devops|infrastructure|technical support|service desk|site reliability|soc analyst)\b/i,
    groups: ["it", "security", "cloud", "code"],
    sheet: [["IT and Support", ["it"]], ["Security", ["security", "compliance", "risk"]], ["Cloud and Systems", ["cloud", "db", "web", "dataeng"]], ["Programming", ["code", "test"]], ["Tools", ["office", "pm", "erp", "crm"]]],
    goal: "keep systems safe and stable",
    projectsFirst: true,
  },
  {
    id: "hr",
    name: "Human resources",
    title: /\b(human (?:resources?|capital)|hr|recruit|talent|people (?:operations|partner|officer)|learning (?:and|&) development|training (?:coordinator|officer|specialist))/i,
    groups: ["hr", "admin", "education", "office"],
    sheet: [["Human Resources", ["hr", "education"]], ["Administration", ["admin", "ops"]], ["Data and Reporting", ["analysis", "bi", "db"]], ["Tools", ["office", "erp", "crm"]], ["Compliance", ["compliance", "legal"]]],
    goal: "help people do their best work",
  },
  {
    id: "admin",
    name: "Administration",
    title: /\b(admin(?:istrat(?:ive|or|ion))?|secretary|office (?:assistant|manager|coordinator)|personal assistant|executive assistant|clerk|data entry|document control|coordinator)\b/i,
    groups: ["admin", "office", "ops", "service"],
    sheet: [["Administration", ["admin", "ops", "hr"]], ["Tools", ["office", "erp", "crm"]], ["Client Work", ["service"]], ["Data and Reporting", ["analysis", "bi", "finance", "accounting"]], ["Projects", ["pm"]]],
    goal: "keep the office organized and the team well supported",
  },
  {
    id: "engineering",
    name: "Engineering",
    title: /\b((?:mechanical|civil|electrical|chemical|industrial|structural|process|maintenance|production|site|field|petroleum|manufacturing|design|mechatronics|automation|quality) engineer|engineer(?:ing)? (?:trainee|intern|graduate)|architect|surveyor|technician)\b/i,
    groups: ["engineering", "quality", "pm", "code"],
    sheet: [["Engineering", ["engineering"]], ["Quality and Safety", ["quality"]], ["Project Work", ["pm", "ops", "supply"]], ["Software and Tools", ["code", "office", "erp", "analysis", "bi"]]],
    goal: "deliver safe work to plan",
    projectsFirst: true,
  },
  {
    id: "quality",
    name: "Quality, health and safety",
    title: /\b(quality|hse|health (?:and|&) safety|safety|qhse|environment)/i,
    groups: ["quality", "engineering", "compliance", "ops"],
    sheet: [["Quality and Safety", ["quality", "compliance", "engineering"]], ["Operations", ["ops", "supply", "pm"]], ["Data and Reporting", ["analysis", "bi", "stats"]], ["Tools", ["office", "erp"]]],
    goal: "keep people safe and standards high",
  },
  {
    id: "sustainability",
    name: "Sustainability",
    title: /\b(sustainab|esg|climate|carbon|csr|social impact|ngo|monitoring (?:and|&) evaluation)/i,
    groups: ["esg", "research", "compliance", "analysis", "pm"],
    sheet: [["Sustainability", ["esg", "compliance", "quality"]], ["Research and Analysis", ["research", "analysis", "stats", "bi", "db"]], ["Projects", ["pm", "strategy", "ba"]], OFFICE],
    goal: "turn sustainability goals into work that can be measured",
  },
  {
    id: "legal",
    name: "Legal",
    title: /\b(legal|law(?:yer)?|paralegal|attorney|counsel|contracts? (?:manager|officer|administrator|specialist))\b/i,
    groups: ["legal", "compliance", "research", "admin"],
    sheet: [["Legal", ["legal", "compliance"]], ["Research and Writing", ["research", "content"]], ["Administration", ["admin"]], OFFICE],
    goal: "give clear and careful legal support",
  },
  {
    id: "education",
    name: "Education and training",
    title: /\b(teach(?:er|ing)|tutor|lecturer|instructor|trainer|education|academic|student (?:affairs|advisor|success)|curriculum|school)\b/i,
    groups: ["education", "content", "admin", "research"],
    sheet: [["Teaching and Training", ["education"]], ["Content and Research", ["content", "research"]], ["Administration", ["admin", "ops", "service"]], ["Tools", ["office", "design"]]],
    goal: "help people learn with clear teaching",
  },
  {
    id: "health",
    name: "Healthcare",
    title: /\b(health(?:care)?|nurse|clinical|medical|pharma(?:cist|cy)?|patient|hospital|laborator|biomedical)/i,
    groups: ["health", "service", "quality", "research"],
    sheet: [["Healthcare", ["health", "quality"]], ["Research", ["research", "analysis", "stats"]], ["Patient and Client Work", ["service", "sales"]], ["Administration and Tools", ["admin", "office", "crm"]]],
    goal: "support safe and kind care",
  },
  {
    id: "retail",
    name: "Retail and hospitality",
    title: /\b(retail|store|shop|hotel|hospitality|restaurant|barista|waiter|cashier|cabin crew|tourism|travel|reservation|event)/i,
    groups: ["hospitality", "service", "sales", "ops"],
    sheet: [["Customer and Sales", ["service", "sales", "hospitality"]], ["Operations", ["ops", "supply", "admin"]], ["Marketing and Events", ["marketing"]], ["Tools", ["office", "crm", "erp"]]],
    goal: "give every guest and customer a great visit",
  },
  {
    id: "general",
    name: "General",
    title: /$^/,
    groups: [],
    sheet: [["Core Skills", ["ops", "admin", "pm", "ba", "strategy", "service", "sales", "marketing", "hr", "supply"]], ["Finance", ["finance", "accounting", "banking", "markets", "risk", "compliance"]], DATA, ["Tools", ["office", "erp", "crm", "design"]]],
    goal: "learn quickly and add value to the team",
  },
];

export const familyById = (id: string): Family => FAMILIES.find((f) => f.id === id) ?? FAMILIES[FAMILIES.length - 1];

/** Titles that hold words from two kinds of jobs. These win over the general patterns above. */
const FIRST: [RegExp, string][] = [
  [/\b(it|technical|tech|desktop|application|software|systems?) support\b|\bhelp ?desk (?:technician|engineer|specialist|analyst|officer)\b|\bcyber ?security\b/i, "it"],
  [/\b(credit|market|operational|enterprise|liquidity|model) risk\b/i, "risk"],
  [/\binvestment bank/i, "investment"],
  [/\bstrateg(?:y|ic) (?:analyst|associate|consultant|officer|manager|intern|planning)\b/i, "strategy"],
  [/\blogistics?\b/i, "supply"],
];

export function familyByTitle(title: string): Family | undefined {
  const first = FIRST.find(([re]) => re.test(title));
  return first ? familyById(first[1]) : FAMILIES.find((f) => f.title.test(title));
}
