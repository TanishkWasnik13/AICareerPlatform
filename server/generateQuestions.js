const fs = require('fs');

const behavioralTopics = [
  "challenging project", "conflict with a teammate", "leadership moment", "failure", "tight deadline",
  "feedback or criticism", "scenario where you went above and beyond", "major change at work", "difficult client interaction",
  "situation of learning a new skill quickly", "disagreement with a manager", "high-pressure situation", "moral dilemma at work",
  "situation involving a poor-performing teammate", "scenario where you took initiative", "innovative solution you proposed", "time you were juggling multiple priorities",
  "process improvement you implemented", "situation with high ambiguity", "challenge involving cross-team communication"
];
const behavioralStarts = [
  "Tell me about a time you had a ",
  "Describe a situation involving a ",
  "Give an example of how you handled a ",
  "Share a story about a ",
  "Discuss your experience with a ",
  "Walk me through a time you dealt with a ",
  "How did you address a ",
  "What is your approach when faced with a ",
  "Can you recall an instance of a ",
  "Reflect on a moment you encountered a "
];

const behavioral = [];
for (let i = 0; i < behavioralTopics.length; i++) {
  for (let j = 0; j < behavioralStarts.length; j++) {
    behavioral.push(`${behavioralStarts[j]}${behavioralTopics[i]}.`);
  }
}

const technicalTopics = [
  "debugging in production", "SQL vs NoSQL trade-offs", "the event loop in JavaScript", "closures and scope", "optimizing slow database queries",
  "RESTful API design principles", "SOLID principles", "garbage collection in modern languages", "microservices architecture vs monolith", "caching strategies",
  "containerization (like Docker/Kubernetes)", "setting up CI/CD pipelines", "Git version control workflows", "testing methodologies (TDD/BDD)",
  "handling concurrency and threads", "addressing security vulnerabilities (OWASP)", "memory leak management", "network protocols (HTTP/TCP)",
  "cloud native services setup (AWS/GCP/Azure)", "front-end state management"
];
const technicalStarts = [
  "How do you approach ",
  "Explain the concept of ",
  "What are your thoughts on ",
  "Describe your experience with ",
  "How would you explain ",
  "Discuss the importance of ",
  "What are the best practices for ",
  "How do you troubleshoot issues in ",
  "Can you elaborate on ",
  "What is your strategy for "
];

const technical = [];
for (let i = 0; i < technicalTopics.length; i++) {
  for (let j = 0; j < technicalStarts.length; j++) {
    technical.push(`${technicalStarts[j]}${technicalTopics[i]}?`);
  }
}

const systemDesignTopics = [
  "a URL shortener service", "a chat application like WhatsApp", "a video streaming platform like YouTube", "a notification system",
  "an online marketplace like Amazon", "a ride-sharing service like Uber", "a social media feed like Twitter", "a highly available key-value store",
  "a scalable web crawler", "a distributed rate limiter", "a ticket booking system like BookMyShow", "a file storage service like Google Drive",
  "a metric collection system", "a distributed cache like Redis", "a collaborative document editor like Google Docs",
  "a location-based nearby search system", "a scalable payment gateway", "a real-time global leader board", "an API gateway",
  "a distributed job scheduling system"
];
const systemDesignStarts = [
  "How would you design ",
  "Walk me through the architecture of ",
  "Discuss the scalability considerations for ",
  "What database choices would you make for ",
  "How would you handle high availability for ",
  "Describe the data modeling for ",
  "What are the main components of ",
  "How would you approach the system design of ",
  "Can you outline the high-level design of ",
  "What trade-offs would you consider when building "
];

const systemDesign = [];
for (let i = 0; i < systemDesignTopics.length; i++) {
  for (let j = 0; j < systemDesignStarts.length; j++) {
    systemDesign.push(`${systemDesignStarts[j]}${systemDesignTopics[i]}?`);
  }
}

const hrTopics = [
  "salary expectations", "long-term career goals", "primary motivation sources", "work-life balance", "ideal work environment",
  "greatest strengths and weaknesses", "team collaboration preferences", "reasons for leaving your current role", "why you want to work at our company",
  "handling stressful situations", "remote work setup and preferences", "learning new technologies", "feedback from past performance reviews",
  "relocation willingness", "leadership aspirations", "problem-solving style", "cultural fit", "professional hobbies and interests",
  "handling constructive criticism", "proudest professional accomplishment"
];
const hrStarts = [
  "What are your thoughts on ",
  "How do you approach ",
  "Can you discuss your ",
  "What is your perspective on ",
  "Tell me about your ",
  "How do you handle ",
  "What are your expectations regarding ",
  "Discuss your views on ",
  "How important is ",
  "Can you elaborate on your "
];

const hr = [];
for (let i = 0; i < hrTopics.length; i++) {
  for (let j = 0; j < hrStarts.length; j++) {
    hr.push(`${hrStarts[j]}${hrTopics[i]}?`);
  }
}

const db = {
  behavioral: behavioral,
  technical: technical,
  "system-design": systemDesign,
  hr: hr
};

const fileContent = 'module.exports = ' + JSON.stringify(db, null, 2) + ';';

fs.writeFileSync('utils/questionBanks.js', fileContent);
console.log('Successfully generated questions array to utils/questionBanks.js');
