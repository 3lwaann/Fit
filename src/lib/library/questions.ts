// Interview questions by kind of job. Each family: what they tend to ask, then good questions to ask them.
// Family ids match roles.ts.

type Bank = { ask: string[]; back: string[] };

export const QUESTIONS: Record<string, Bank> = {
  data: {
    ask: ["You get a messy dataset with missing values. What do you do first?", "How would you explain a surprising number to a manager who doesn't work with data?", "Two reports show different totals for the same thing. How do you find out why?"],
    back: ["Which decisions will this person's reports feed into?", "How clean is the data today, and who owns it?"],
  },
  bi: {
    ask: ["How do you decide what goes on a dashboard and what stays off?", "A dashboard is slow. Where do you look first?", "How do you check that a dashboard's numbers are right before you share it?"],
    back: ["How many people use the dashboards today, and what do they complain about?", "Where does the data come from, and how often does it refresh?"],
  },
  science: {
    ask: ["Walk me through one model from the question to the result. What would you change now?", "How do you know a model is good enough to use?", "How would you explain precision and recall to someone in sales?"],
    back: ["Which models are in use today, and who maintains them?", "How do ideas move from a notebook into the product here?"],
  },
  dataeng: {
    ask: ["A nightly pipeline failed at 3 am. What happens next?", "How do you make a load safe to run twice?", "When would you choose a warehouse table over a view?"],
    back: ["What breaks most often in the pipelines today?", "How do teams tell you when data looks wrong?"],
  },
  ba: {
    ask: ["Two managers want opposite things. How do you get to one requirement?", "How do you find out what a user really needs, not only what they ask for?", "How would you map a process nobody has written down?"],
    back: ["Which process does the team most want fixed this year?", "Who signs off requirements here?"],
  },
  finance: {
    ask: ["Walk me through how the three financial statements connect.", "Actual costs came in 15% over budget. How do you explain it?", "Which numbers would you check first to judge a company's health?"],
    back: ["What does month end look like for this team?", "Which reports does management rely on most?"],
  },
  accounting: {
    ask: ["Walk me through how you close a month.", "A reconciliation is off by a small amount. How do you find it?", "How do you treat an expense that was paid but belongs to next month?"],
    back: ["How many days does the month end close take today?", "Which accounting system do you use, and is a change planned?"],
  },
  banking: {
    ask: ["A customer wants something that policy doesn't allow. What do you say?", "What would make you suspicious about a transaction?", "How do you keep mistakes out of work with many small steps?"],
    back: ["Which products is the bank pushing this year?", "What does good performance look like after six months?"],
  },
  risk: {
    ask: ["How would you rank three risks when you can only fix one this month?", "Tell me about a risk you spotted before others did.", "How do you explain a risk to a team that thinks it slows them down?"],
    back: ["Which risks take most of the team's time right now?", "How does the risk team work with the business?"],
  },
  compliance: {
    ask: ["What are the steps of a customer due diligence check?", "A colleague asks you to skip a check to save time. What do you do?", "How do you keep up with new rules?"],
    back: ["Which regulation is the team preparing for now?", "How are alerts reviewed today, and how many come in?"],
  },
  investment: {
    ask: ["Pitch me one company you would invest in, and one risk.", "How would you value a company with no profit yet?", "What happened in the markets this week that matters to us?"],
    back: ["How does an idea move from research to a decision here?", "Which sectors is the team looking at now?"],
  },
  strategy: {
    ask: ["Our sales dropped 10% in a quarter. How do you work out why?", "How many coffee shops could a city of one million people support?", "Tell me about a recommendation of yours that people didn't like."],
    back: ["What does a typical project look like from start to end?", "How much time does the team spend with clients?"],
  },
  operations: {
    ask: ["Which process did you make faster or simpler, and how do you know it worked?", "Three urgent things land at once. How do you choose?", "How do you spot a problem before it reaches the customer?"],
    back: ["Where does work get stuck most often today?", "Which numbers does the team look at every day?"],
  },
  project: {
    ask: ["A project is two weeks late. What do you do on day one?", "How do you handle a stakeholder who keeps adding things?", "How do you keep people updated without too many meetings?"],
    back: ["How many projects would I carry at the same time?", "What made the last project here succeed or fail?"],
  },
  product: {
    ask: ["Pick a product you use every day. What would you change first?", "How do you decide what not to build?", "How would you measure if a new feature worked?"],
    back: ["What did the team decide not to build lately, and why?", "How close is this role to real users?"],
  },
  supply: {
    ask: ["A key supplier is late. Walk me through your next hour.", "How do you decide how much stock to hold?", "How do you compare two suppliers when the cheaper one is slower?"],
    back: ["Which items cause the most delays?", "How are suppliers reviewed today?"],
  },
  sales: {
    ask: ["Sell me something on this table.", "A customer says it's too expensive. What do you answer?", "How do you plan a week to reach your target?"],
    back: ["What does the target look like for the first six months?", "Where do most good leads come from today?"],
  },
  service: {
    ask: ["Tell me about the angriest customer you helped. What did you do?", "You don't know the answer and the customer is waiting. What do you say?", "How do you stay patient late in a long shift?"],
    back: ["What do customers contact you about most?", "How is good service measured here?"],
  },
  marketing: {
    ask: ["Tell me about a campaign you liked lately. Why did it work?", "You have a small budget and one month. Where do you spend it?", "Which numbers tell you a post did well?"],
    back: ["Which channel works best for you now?", "Who approves content before it goes out?"],
  },
  content: {
    ask: ["How do you write about a topic you know nothing about yet?", "Show me something you wrote and what you would change now.", "How do you check facts before you publish?"],
    back: ["Who reads this content, and what should they do after?", "What does the editing process look like?"],
  },
  design: {
    ask: ["Walk me through one piece in your portfolio, from the problem to the result.", "How do you react when someone dislikes your design?", "How do you design when there is no time for research?"],
    back: ["Is there a design system, and who looks after it?", "How early does design join a project?"],
  },
  software: {
    ask: ["Tell me about a bug that took you a long time. How did you find it?", "How do you decide between a quick fix and a proper one?", "What do you look for when you review someone's code?"],
    back: ["How does a change get from my laptop to production?", "Which part of the code does the team avoid touching?"],
  },
  it: {
    ask: ["A user says the internet is down. What do you check, in order?", "How do you explain a technical fix to someone who isn't technical?", "Ten tickets arrive together. Which one goes first?"],
    back: ["What are the most common tickets?", "Which systems would I look after?"],
  },
  hr: {
    ask: ["How would you find people for a role that gets few applicants?", "An employee tells you something in confidence that worries you. What do you do?", "How do you give a candidate bad news?"],
    back: ["Which roles are hardest to fill here?", "What is the team changing about how people join?"],
  },
  admin: {
    ask: ["How do you keep track of many small tasks for different people?", "Two people need you at the same moment. What do you do?", "How do you handle papers or messages that must stay private?"],
    back: ["Who would I support day to day?", "What should run more smoothly than it does now?"],
  },
  engineering: {
    ask: ["Walk me through a design you worked on and one choice you had to defend.", "The drawing and the site don't match. What do you do?", "How do you balance cost, time and safety?"],
    back: ["Which projects would I join first?", "How do design and site teams work together here?"],
  },
  quality: {
    ask: ["You find a problem right before delivery. What do you do?", "How do you find the real cause and not only the symptom?", "How do you get people to follow a safety rule they find annoying?"],
    back: ["Which quality issue comes back most often?", "Which standards are you audited against?"],
  },
  sustainability: {
    ask: ["Which sustainability numbers matter most in this industry?", "How would you collect data from teams that don't report it today?", "How do you make the case to someone who only sees the cost?"],
    back: ["Which reporting standard do you follow?", "What target is hardest to reach right now?"],
  },
  legal: {
    ask: ["How do you review a contract when you have only one hour?", "Explain a legal point to a manager in two sentences.", "What do you do when the law isn't clear?"],
    back: ["What kind of work fills most of the week?", "How early does the legal team join a deal?"],
  },
  education: {
    ask: ["A student stopped trying. What do you do?", "How do you teach one topic to a group with very different levels?", "How do you know a lesson worked?"],
    back: ["How big are the classes?", "What support do new teachers get?"],
  },
  health: {
    ask: ["How do you stay calm and careful when it gets busy?", "A patient refuses treatment. What do you do?", "Tell me about a mistake or near miss and what you changed after."],
    back: ["How many patients does one person look after per shift?", "What does the first month look like for someone new?"],
  },
  retail: {
    ask: ["The shop is full and a colleague is off sick. What do you do?", "How do you help a customer who doesn't know what they want?", "What do you do if the till is short at closing?"],
    back: ["Which hours are the busiest?", "How is the team set up on a normal shift?"],
  },
  general: {
    ask: ["Tell me about something hard you had to learn quickly.", "What does a good day at work look like for you?", "Tell me about a time a plan changed at the last minute."],
    back: ["What would I work on in the first month?", "What do people like about working here?"],
  },
};

/** Asked in almost every interview. */
export const COMMON = [
  "Why do you want to work here?",
  "Tell me about a time something went wrong. What did you do?",
  "Tell me about a time you worked with someone difficult.",
  "Where do you want to be in three years?",
];
export const COMMON_BACK = ["What would make you say, after six months, that hiring me was the right choice?", "What are the next steps, and when can I expect to hear from you?"];
