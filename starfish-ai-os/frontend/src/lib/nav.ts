import {
  Bot,
  Building2,
  ClipboardCheck,
  Factory,
  FlaskConical,
  Headset,
  LayoutDashboard,
  LibraryBig,
  LineChart,
  type LucideIcon,
  Megaphone,
  Network,
  Package,
  Plug,
  ScrollText,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  SquareCheckBig,
  TrendingUp,
  Truck,
  Users,
  UserRoundCog,
  Wallet,
  Wrench,
} from "lucide-react";

export type NavItem = {
  slug: string; // "" is the CEO Command Centre at "/"
  label: string;
  icon: LucideIcon;
  milestone: number;
  summary: string;
};

export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "Command",
    items: [
      { slug: "", label: "CEO Command Centre", icon: LayoutDashboard, milestone: 1, summary: "Company-wide live view for the human CEO." },
      { slug: "ai-ceo", label: "AI CEO", icon: Sparkles, milestone: 3, summary: "Chat with the AI CEO. Answers cite their source records and separate facts from recommendations." },
      { slug: "ai-workforce", label: "AI Workforce", icon: Bot, milestone: 3, summary: "Registry of AI executives, managers and employees with prompts, tools, permissions, cost and status." },
      { slug: "approvals", label: "Approvals", icon: ShieldCheck, milestone: 5, summary: "Restricted actions bound to an exact payload hash, waiting for an authorised human decision." },
      { slug: "tasks", label: "Tasks", icon: SquareCheckBig, milestone: 4, summary: "Create, assign, delegate, escalate and verify work for AI agents and people." },
    ],
  },
  {
    label: "Organisation",
    items: [
      { slug: "branches", label: "Branches", icon: Building2, milestone: 2, summary: "Branches, their departments, managers and access boundaries." },
      { slug: "departments", label: "Departments", icon: Network, milestone: 2, summary: "Central and branch departments with reporting lines." },
      { slug: "employees", label: "Human Employees", icon: Users, milestone: 2, summary: "Employee profiles, roles, branch allocation and workload." },
    ],
  },
  {
    label: "Operations",
    items: [
      { slug: "production", label: "Production", icon: Factory, milestone: 6, summary: "Production orders, work orders, routing, assembly status and traceability." },
      { slug: "engineering", label: "Engineering", icon: FlaskConical, milestone: 6, summary: "BOMs, specifications, technical documents and engineering change requests." },
      { slug: "quality", label: "Quality Control", icon: ClipboardCheck, milestone: 6, summary: "Inspections, defects, rework and final human QC sign-off." },
      { slug: "inventory", label: "Inventory", icon: Package, milestone: 6, summary: "Warehouses, stock balances, movements, transfers and reorder alerts." },
      { slug: "procurement", label: "Procurement", icon: ShoppingCart, milestone: 6, summary: "Vendors, requisitions, quotations, purchase order drafts and goods receipts." },
      { slug: "sales", label: "Sales & CRM", icon: TrendingUp, milestone: 7, summary: "Leads, customers, opportunities, quotations and sales orders." },
      { slug: "marketing", label: "Marketing", icon: Megaphone, milestone: 7, summary: "SEO, content, ads analysis and campaign reporting." },
      { slug: "finance", label: "Finance", icon: Wallet, milestone: 7, summary: "Invoices, expenses, receivables and payables. The accounting system stays the ledger." },
      { slug: "hr", label: "HR", icon: UserRoundCog, milestone: 7, summary: "Attendance, leave, recruitment and training records." },
      { slug: "logistics", label: "Logistics", icon: Truck, milestone: 7, summary: "Dispatch, shipments, delivery status and installation coordination." },
      { slug: "support", label: "Customer Support", icon: Headset, milestone: 7, summary: "Enquiries, tickets, complaints and escalations." },
      { slug: "service", label: "Service", icon: Wrench, milestone: 7, summary: "Installations, warranty cases, service tickets and maintenance." },
    ],
  },
  {
    label: "Insight & system",
    items: [
      { slug: "analytics", label: "Analytics", icon: LineChart, milestone: 7, summary: "Cross-branch trends, anomalies and management reports." },
      { slug: "knowledge", label: "Company Knowledge", icon: LibraryBig, milestone: 3, summary: "Policies, SOPs, manuals and specifications with permission-aware search and citations." },
      { slug: "integrations", label: "Integrations", icon: Plug, milestone: 8, summary: "n8n, webhooks, accounting and communication channels." },
      { slug: "audit-logs", label: "Audit Logs", icon: ScrollText, milestone: 5, summary: "Immutable record of every important action and approval." },
      { slug: "settings", label: "Settings", icon: SlidersHorizontal, milestone: 2, summary: "Company, branches, roles, AI limits and the kill switch." },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);

export const MODULE_SLUGS = NAV_ITEMS.filter((i) => i.slug !== "").map((i) => i.slug);

export function findModule(slug: string): NavItem | undefined {
  return NAV_ITEMS.find((i) => i.slug === slug);
}

