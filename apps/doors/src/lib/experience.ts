export interface Job {
  employer: string;
  /** What stands on the container, in the two lines it breaks into. */
  sign: readonly [string, string];
  role: string;
  years: string;
  text: string;
  /** Most telling first. The label shows no more than `SHOWN` of them. */
  tools: readonly string[];
  /** It was no job, but studies. */
  degree?: boolean;
}

export const SHOWN = 8;

/** Newest first, as on LinkedIn. */
export const JOBS: readonly Job[] = [
  {
    employer: "Co-operative Bank of Kenya",
    sign: ["Co-operative", "Bank of Kenya"],
    role: "Full Stack Engineer",
    years: "Oct 2026 – now",
    text: "Full-time in Nairobi: Java and Spring Boot behind the scenes, Vue.js in front, Oracle databases underneath.",
    tools: ["Java", "Spring Boot", "Vue.js", "Oracle SQL", "Active Directory", "SOA"],
  },
  {
    employer: "Webline Technologies",
    sign: ["Webline", "Technologies"],
    role: "Full-Stack Developer",
    years: "Oct 2024 – Oct 2026",
    text: "Built a commerce platform: storefronts, dashboards and APIs, M-\u2060Pesa payments, a search that understands people and a recommender that learns from them.",
    tools: [
      "TypeScript",
      "React",
      "Next.js",
      "Go",
      "Node.js",
      "PostgreSQL",
      "Cloudflare Workers",
      "M-Pesa",
      "Vector search",
      "Redis",
      "Docker",
      "AWS S3",
      "Tailwind CSS",
      "GitHub Actions",
    ],
  },
  {
    employer: "Webline Technologies",
    sign: ["Webline", "Technologies"],
    role: "Software Engineering Intern",
    years: "Apr – Sep 2024",
    text: "Built the first version of an online shop: catalogue, cart and checkout in React, on APIs in Go.",
    tools: ["React", "Go", "REST APIs", "Git"],
  },
  {
    employer: "Pan Africa Christian University",
    sign: ["PAC", "University"],
    role: "ICT Intern",
    years: "Jan – Mar 2024",
    text: "First-line support for staff and students: network faults, Wi-Fi, new devices, and a record of every issue.",
    tools: ["Networking", "Wi-Fi & LAN", "User support"],
  },
  {
    employer: "Kenyatta University",
    sign: ["Kenyatta", "University"],
    role: "BSc Computer Science",
    years: "2021 – 2025",
    text: "The final-year project was HealthMate, a platform for patients and doctors in Go and PostgreSQL. Certificates in cloud and software architecture followed in 2026.",
    tools: ["First Class Honours", "OCI Architect", "Software architecture"],
    degree: true,
  },
];

export const STACK: readonly { name: string; tags: readonly string[] }[] = [
  {
    name: "Frontend",
    tags: ["React", "Next.js", "Vue.js", "TypeScript", "Tailwind CSS", "GSAP"],
  },
  {
    name: "Backend",
    tags: ["Java", "Spring Boot", "Go", "Node.js", "Django", "oRPC", "GraphQL"],
  },
  { name: "Data", tags: ["PostgreSQL", "Oracle SQL", "MongoDB", "Redis", "D1", "Convex"] },
  { name: "Cloud", tags: ["Cloudflare", "AWS", "Docker", "CI/CD"] },
  { name: "Payments", tags: ["M-Pesa", "Stripe", "Paystack", "PayPal"] },
  { name: "AI, realtime", tags: ["LLMs", "Vector search", "WebSockets"] },
];
