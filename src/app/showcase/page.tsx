"use client";

import { useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, BedDouble, Bell, Building2,
  CalendarDays, Check, CheckCircle2, ChevronRight, CircleDollarSign,
  ClipboardCheck, Clock3, CreditCard, Headphones, Hotel, LayoutDashboard,
  Menu, MessageSquare, MoreHorizontal, Plus, Search, ShieldCheck,
  Sparkles, Users, WandSparkles, X,
} from "lucide-react";

type View = "overview" | "rooms" | "reservations" | "workforce" | "guest" | "ai";

const initialRequests = [
  { id: "NX-2084", room: "204", guest: "David Okafor", title: "Two extra towels", team: "Housekeeping", assignee: "Amaka Eze", priority: "Normal", status: "In progress", time: "2 min ago" },
  { id: "NX-2083", room: "311", guest: "Maya Johnson", title: "Air conditioning not cooling", team: "Maintenance", assignee: "Tunde Bello", priority: "Urgent", status: "Assigned", time: "5 min ago" },
  { id: "NX-2082", room: "118", guest: "Chidi Nwosu", title: "Jollof rice and Chapman", team: "Food & beverage", assignee: "Kitchen team", priority: "Normal", status: "Pending", time: "8 min ago" },
];

const nav: { id: View; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "rooms", label: "Room operations", icon: BedDouble },
  { id: "reservations", label: "Reservations", icon: CalendarDays },
  { id: "workforce", label: "Workforce", icon: Users },
  { id: "guest", label: "Guest experience", icon: Headphones },
  { id: "ai", label: "AI CORE", icon: Sparkles },
];

const money = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });

export default function ShowcasePage() {
  const [view, setView] = useState<View>("overview");
  const [requests, setRequests] = useState(initialRequests);
  const [toast, setToast] = useState("");
  const [approved, setApproved] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [guestSent, setGuestSent] = useState(false);
  const [query, setQuery] = useState("Please send two extra towels to my room");

  const openCount = useMemo(() => requests.filter((r) => r.status !== "Completed").length, [requests]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function addRequest() {
    if (requests.some((r) => r.id === "NX-2085")) {
      notify("The sample request is already on the operations board.");
      return;
    }
    setRequests((items) => [{ id: "NX-2085", room: "402", guest: "Adaeze Obi", title: "Extra pillows, please", team: "Housekeeping", assignee: "Unassigned", priority: "Normal", status: "Pending", time: "Just now" }, ...items]);
    setView("overview");
    notify("New guest request added to the sample operations board.");
  }

  function assignRequest(id: string) {
    setRequests((items) => items.map((r) => r.id === id ? { ...r, assignee: r.team === "Maintenance" ? "Tunde Bello" : "Amaka Eze", status: "Assigned" } : r));
    notify("Sample request assigned to the appropriate team.");
  }

  function completeRequest(id: string) {
    setRequests((items) => items.map((r) => r.id === id ? { ...r, status: "Completed" } : r));
    notify("Sample request marked complete.");
  }

  return (
    <main className="min-h-screen bg-[#f4f6fa] text-[#152238]">
      <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-7">
        <div className="flex items-center gap-3">
          <button className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation"><Menu size={20} /></button>
          <div className="flex size-9 items-center justify-center rounded-xl bg-[#102747] text-white"><Hotel size={19} /></div>
          <div><div className="text-[15px] font-extrabold tracking-[0.16em]">NEXORA</div><div className="text-[10px] font-semibold tracking-[0.2em] text-slate-400">HOSPITALITY OPERATING SYSTEM</div></div>
        </div>
        <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:flex"><span className="size-1.5 rounded-full bg-emerald-500" /> INTERACTIVE PRODUCT TOUR</div>
        <div className="flex items-center gap-3"><button className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100" aria-label="Notifications"><Bell size={19} /><span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-blue-600" /></button><div className="flex size-9 items-center justify-center rounded-full bg-[#dce8f8] text-xs font-bold text-[#24466f]">AO</div></div>
      </header>

      <div className="mx-auto flex max-w-[1500px]">
        <aside className={`fixed inset-y-[68px] left-0 z-20 w-[255px] border-r border-slate-200 bg-white p-4 transition-transform lg:sticky lg:top-[68px] lg:h-[calc(100vh-68px)] lg:translate-x-0 ${mobileNav ? "translate-x-0" : "-translate-x-full"}`}>
          <div className="mb-5 rounded-2xl bg-[#102747] p-4 text-white"><div className="flex items-center gap-2 text-xs text-blue-200"><Building2 size={14} /> DEMO PROPERTY</div><div className="mt-2 text-[15px] font-bold">Amber Coast Hotel</div><div className="mt-1 text-xs text-blue-100/70">Lagos, Nigeria · 48 rooms</div><div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs"><span className="text-blue-100/70">Property status</span><span className="flex items-center gap-1.5 font-semibold"><span className="size-1.5 rounded-full bg-emerald-400" /> Operational</span></div></div>
          <p className="px-3 pb-2 text-[10px] font-bold tracking-[0.18em] text-slate-400">HOTEL MANAGEMENT</p>
          <nav className="space-y-1">{nav.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { setView(id); setMobileNav(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition ${view === id ? "bg-[#eaf1fb] text-[#174477]" : "text-slate-600 hover:bg-slate-50"}`}><Icon size={17} />{label}{id === "ai" && <span className="ml-auto rounded-full bg-violet-100 px-2 py-0.5 text-[9px] font-bold text-violet-700">AI</span>}</button>)}</nav>
          <div className="mt-7 rounded-xl border border-slate-200 p-3"><div className="flex items-center gap-2 text-xs font-bold"><ShieldCheck size={15} className="text-emerald-600" /> Controlled autonomy</div><p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">Sensitive actions remain permission-checked and approval-gated.</p></div>
          <div className="absolute bottom-5 left-4 right-4 text-[10px] text-slate-400">NEXORA · HOTEL-FIRST PREVIEW</div>
        </aside>

        <section className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div><div className="text-xs font-semibold text-[#37699e]">MONDAY, 30 NOVEMBER 2026 · LAGOS</div><h1 className="mt-1 text-2xl font-extrabold tracking-tight md:text-[30px]">{nav.find((n) => n.id === view)?.label ?? "Overview"}</h1><p className="mt-1 text-sm text-slate-500">One connected view of your hotel's people, rooms and guest experience.</p></div>
            <div className="flex gap-2"><button onClick={() => notify("This preview uses illustrative data; connect a hotel account for live operations.")} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><MoreHorizontal size={16} /></button><button onClick={addRequest} className="flex items-center gap-2 rounded-xl bg-[#174477] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#12365f]"><Plus size={15} /> Add sample request</button></div>
          </div>

          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/80 p-4"><Sparkles size={18} className="mt-0.5 shrink-0 text-blue-700" /><div><div className="text-xs font-bold text-blue-900">A guided, interactive product preview</div><p className="mt-1 text-xs leading-relaxed text-blue-800/80">This tour uses illustrative hotel data to demonstrate the intended workflows. Actions here change the preview only; they do not update a live hotel's records or process payments.</p></div></div>

          {view === "overview" && <Overview requests={requests} openCount={openCount} assign={assignRequest} complete={completeRequest} setView={setView} />}
          {view === "rooms" && <Rooms />}
          {view === "reservations" && <Reservations />}
          {view === "workforce" && <Workforce />}
          {view === "guest" && <Guest query={query} setQuery={setQuery} sent={guestSent} onSend={() => { setGuestSent(true); notify("Guest request submitted in the interactive preview."); }} />}
          {view === "ai" && <AI approved={approved} onApprove={() => { setApproved(true); notify("Illustrative approval recorded in this preview only."); }} />}
        </section>
      </div>
      {mobileNav && <button className="fixed inset-0 z-10 bg-slate-950/30 lg:hidden" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
      {toast && <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#102747] px-5 py-3 text-xs font-semibold text-white shadow-xl">{toast}</div>}
    </main>
  );
}

function Metric({ label, value, detail, icon: Icon, trend }: { label: string; value: string; detail: string; icon: typeof Activity; trend?: string }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_10px_rgba(16,39,71,.03)]"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">{label}</span><span className="flex size-8 items-center justify-center rounded-xl bg-slate-50 text-[#37699e]"><Icon size={16} /></span></div><div className="mt-3 flex items-end justify-between"><strong className="text-2xl font-extrabold tracking-tight">{value}</strong>{trend && <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600"><ArrowUpRight size={12} />{trend}</span>}</div><p className="mt-1 text-[11px] text-slate-400">{detail}</p></article>;
}

function SectionTitle({ title, note }: { title: string; note: string }) { return <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-sm font-extrabold">{title}</h2><p className="mt-1 text-xs text-slate-500">{note}</p></div><button className="text-xs font-bold text-[#37699e]">View all <ChevronRight size={13} className="inline" /></button></div>; }

function Overview({ requests, openCount, assign, complete, setView }: { requests: typeof initialRequests; openCount: number; assign: (id: string) => void; complete: (id: string) => void; setView: (view: View) => void }) {
  return <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric label="Room occupancy" value="79%" detail="38 of 48 rooms occupied" icon={BedDouble} trend="4.2%" /><Metric label="Guests in-house" value="64" detail="7 arrivals · 5 departures today" icon={Users} /><Metric label="Open guest requests" value={String(openCount)} detail="2 urgent · 4 awaiting assignment" icon={MessageSquare} /><Metric label="Today's collections" value={money.format(2845000)} detail="Sandbox ledger · illustrative" icon={CircleDollarSign} trend="8.1%" /></div>
    <div className="mt-6 grid gap-5 xl:grid-cols-[1.5fr_1fr]"><section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Live guest operations" note="A shared queue across reception and hotel departments" /><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left"><thead><tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wide text-slate-400"><th className="pb-3">Request</th><th className="pb-3">Department</th><th className="pb-3">Priority</th><th className="pb-3">Status</th><th className="pb-3">Action</th></tr></thead><tbody>{requests.map((r) => <tr key={r.id} className="border-b border-slate-50 last:border-0"><td className="py-3 pr-3"><div className="text-xs font-bold">{r.title}</div><div className="mt-1 text-[10px] text-slate-400">Room {r.room} · {r.guest}</div></td><td className="py-3 text-xs text-slate-600">{r.team}<div className="mt-1 text-[10px] text-slate-400">{r.assignee}</div></td><td className="py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${r.priority === "Urgent" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{r.priority}</span></td><td className="py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${r.status === "Completed" ? "bg-emerald-50 text-emerald-700" : r.status === "Pending" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}`}>{r.status}</span></td><td className="py-3">{r.status === "Pending" ? <button onClick={() => assign(r.id)} className="text-[10px] font-bold text-[#245b91]">Assign</button> : r.status !== "Completed" ? <button onClick={() => complete(r.id)} className="text-[10px] font-bold text-emerald-700">Complete</button> : <Check size={14} className="text-emerald-600" />}</td></tr>)}</tbody></table></div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Operational pulse" note="Today's property snapshot" /><div className="space-y-4"><Pulse label="Housekeeping readiness" value={86} detail="41 rooms inspected or ready" /><Pulse label="Request response SLA" value={92} detail="Within target response time" /><Pulse label="Staff on duty" value={78} detail="14 of 18 scheduled team members" /></div><button onClick={() => setView("workforce")} className="mt-6 flex w-full items-center justify-between rounded-xl bg-[#f4f7fb] p-3 text-xs font-bold text-[#245b91]">Open workforce <ChevronRight size={15} /></button></section></div>
    <div className="mt-5 grid gap-3 sm:grid-cols-3"><MiniCard icon={BedDouble} title="Room operations" text="Room readiness, occupancy and maintenance" onClick={() => setView("rooms")} /><MiniCard icon={CalendarDays} title="Reservations" text="Arrivals, departures and guest stays" onClick={() => setView("reservations")} /><MiniCard icon={Sparkles} title="AI CORE" text="Operational insights and manager approvals" onClick={() => setView("ai")} /></div></>;
}

function Pulse({ label, value, detail }: { label: string; value: number; detail: string }) { return <div><div className="flex justify-between text-xs"><span className="font-semibold">{label}</span><strong>{value}%</strong></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#3977b9]" style={{ width: `${value}%` }} /></div><p className="mt-1.5 text-[10px] text-slate-400">{detail}</p></div>; }
function MiniCard({ icon: Icon, title, text, onClick }: { icon: typeof Activity; title: string; text: string; onClick: () => void }) { return <button onClick={onClick} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-blue-200 hover:shadow-sm"><span className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-[#245b91]"><Icon size={18} /></span><span className="min-w-0 flex-1"><strong className="block text-xs">{title}</strong><span className="mt-1 block text-[10px] text-slate-500">{text}</span></span><ChevronRight size={15} className="text-slate-400" /></button>; }

function Rooms() { const rooms = [["101","Occupied","Guest checked in"],["102","Available","Clean and inspected"],["103","Cleaning","Housekeeping assigned"],["204","Occupied","Guest checked in"],["205","Maintenance","AC inspection required"],["311","Occupied","Guest checked in"],["402","Available","Ready for arrival"],["407","Cleaning","Turnover in progress"]]; return <section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Room readiness board" note="Illustrative room inventory · 48 rooms across 4 floors" /><div className="mb-4 flex flex-wrap gap-2 text-[10px]">{["Occupied","Available","Cleaning","Maintenance"].map((s,i)=><span key={s} className="rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600">{s} · {[38,6,3,1][i]}</span>)}</div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{rooms.map(([n,s,d])=><article key={n} className="rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between"><span className="text-lg font-extrabold">Room {n}</span><span className={`rounded-full px-2 py-1 text-[9px] font-bold ${s === "Occupied" ? "bg-blue-50 text-blue-700" : s === "Available" ? "bg-emerald-50 text-emerald-700" : s === "Cleaning" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}>{s}</span></div><p className="mt-3 text-[11px] text-slate-500">{d}</p></article>)}</div></section>; }

function Reservations() { const rows = [["AC-2401","Adaeze Obi","402","30 Nov – 2 Dec","Checked in"],["AC-2402","David Okafor","204","29 Nov – 2 Dec","Checked in"],["AC-2403","Maya Johnson","311","30 Nov – 3 Dec","Checked in"],["AC-2404","Chidi Nwosu","118","30 Nov – 1 Dec","Arriving"]]; return <section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Reservations & guest stays" note="A unified view of arrivals, in-house guests and departures" /><div className="grid gap-3 sm:grid-cols-3"><Metric label="Arrivals today" value="7" detail="4 confirmed · 3 expected" icon={ArrowDownRight} /><Metric label="In-house" value="64" detail="Across 38 occupied rooms" icon={Hotel} /><Metric label="Departures today" value="5" detail="2 pending checkout" icon={ArrowUpRight} /></div><div className="mt-5 overflow-x-auto"><table className="w-full min-w-[580px] text-left text-xs"><thead className="text-[10px] uppercase text-slate-400"><tr><th className="pb-3">Booking</th><th className="pb-3">Guest</th><th className="pb-3">Room</th><th className="pb-3">Stay</th><th className="pb-3">Status</th></tr></thead><tbody>{rows.map((r)=><tr key={r[0]} className="border-t border-slate-100"><td className="py-3 font-bold">{r[0]}</td><td className="py-3">{r[1]}</td><td className="py-3">{r[2]}</td><td className="py-3 text-slate-500">{r[3]}</td><td className="py-3"><span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">{r[4]}</span></td></tr>)}</tbody></table></div></section>; }

function Workforce() { const staff = [["Amaka Eze","Housekeeping","On duty","4 open tasks"],["Tunde Bello","Maintenance","On duty","2 open tasks"],["Grace Adeyemi","Front desk","On duty","Front desk lead"],["Funmi Adebayo","Management","On duty","General manager"],["Bisi James","Housekeeping","Off duty","Next shift 4pm"]]; return <section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Workforce & department coverage" note="Role-scoped teams, assignments and duty status" /><div className="grid gap-3 sm:grid-cols-3"><Metric label="Team members" value="18" detail="Across 5 departments" icon={Users} /><Metric label="On duty" value="14" detail="78% of scheduled staff" icon={Activity} /><Metric label="Tasks assigned" value="23" detail="4 awaiting acceptance" icon={ClipboardCheck} /></div><div className="mt-5 space-y-2">{staff.map(([name,dept,status,detail])=><div key={name} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3"><div className="flex items-center gap-3"><div className="flex size-9 items-center justify-center rounded-full bg-[#eaf1fb] text-xs font-bold text-[#245b91]">{name.split(" ").map(x=>x[0]).join("")}</div><div><div className="text-xs font-bold">{name}</div><div className="mt-1 text-[10px] text-slate-500">{dept} · {detail}</div></div></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${status === "On duty" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{status}</span></div>)}</div></section>; }

function Guest({ query, setQuery, sent, onSend }: { query: string; setQuery: (value: string) => void; sent: boolean; onSend: () => void }) { return <div className="grid gap-5 lg:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Guest mobile experience" note="A web-based stay companion — no app installation required" /><div className="mx-auto max-w-[310px] rounded-[32px] border-[7px] border-[#182b43] bg-[#f8fafc] p-4 shadow-xl"><div className="mx-auto mb-4 h-1 w-16 rounded-full bg-slate-300" /><div className="text-center"><div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-[#102747] text-white"><Hotel size={19} /></div><div className="mt-3 text-sm font-extrabold">Good afternoon, David</div><div className="mt-1 text-[10px] text-slate-500">Room 204 · Amber Coast Hotel</div></div><div className="mt-5 rounded-xl bg-white p-3 shadow-sm"><div className="text-[10px] font-bold text-slate-400">YOUR STAY</div><div className="mt-2 text-xs font-bold">Everything you need, in one place.</div><div className="mt-3 grid grid-cols-2 gap-2">{["Request service","Your bill","Food & drinks","Stay details"].map((x)=><div key={x} className="rounded-lg border border-slate-100 p-2 text-center text-[10px] font-semibold">{x}</div>)}</div></div><div className="mt-3 rounded-xl bg-white p-3 shadow-sm"><div className="text-xs font-bold">Need anything?</div><div className="mt-2 text-[10px] text-slate-500">Tell us what you need and we'll route it to the right team.</div><div className="mt-3 rounded-lg border border-slate-200 p-2 text-[10px] text-slate-600">{sent ? "Request received · Housekeeping" : "Describe a request…"}</div></div></div></section><section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Try a guest request" note="Type a request and see the sample guest journey" /><label className="text-xs font-bold">What do you need during your stay?</label><textarea value={query} onChange={(e)=>setQuery(e.target.value)} rows={4} className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-400" /><div className="mt-3 rounded-xl bg-blue-50 p-3"><div className="flex items-center gap-2 text-xs font-bold text-blue-900"><WandSparkles size={15} /> AI-assisted routing preview</div><p className="mt-1 text-xs text-blue-800/80">Suggested department: <strong>Housekeeping</strong> · Priority: <strong>Normal</strong></p></div><button onClick={onSend} disabled={sent || !query.trim()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#174477] px-4 py-3 text-xs font-bold text-white disabled:opacity-50">{sent ? <><CheckCircle2 size={15} /> Request received in preview</> : <>Send sample request <ChevronRight size={15} /></>}</button><p className="mt-3 text-[10px] text-slate-400">Preview interaction only. No guest record or staff notification is created.</p></section></div>; }

function AI({ approved, onApprove }: { approved: boolean; onApprove: () => void }) { return <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]"><section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="AI CORE · Operational intelligence" note="Event-driven assistance with human approval for impactful actions" /><div className="rounded-xl bg-[#102747] p-5 text-white"><div className="flex items-center gap-2 text-xs font-bold text-blue-200"><Sparkles size={16} /> SHIFT INTELLIGENCE</div><p className="mt-3 text-lg font-bold leading-relaxed">Housekeeping is handling the highest request volume this shift. Two guest requests may need manager attention.</p><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-lg bg-white/10 p-3"><div className="text-xl font-extrabold">92%</div><div className="mt-1 text-[10px] text-blue-100/70">Response SLA</div></div><div className="rounded-lg bg-white/10 p-3"><div className="text-xl font-extrabold">2</div><div className="mt-1 text-[10px] text-blue-100/70">Priority alerts</div></div></div></div><div className="mt-5 rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between"><div className="text-xs font-bold">Suggested priority escalation</div><span className="rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-700">{approved ? "Approved in preview" : "Awaiting approval"}</span></div><p className="mt-2 text-xs leading-relaxed text-slate-600">A maintenance request about an air-conditioning fault has remained open. AI suggests raising its priority so the manager can review it promptly.</p><div className="mt-3 flex flex-wrap gap-2 text-[10px] text-slate-500"><span className="rounded-full bg-slate-100 px-2 py-1">Request NX-2083</span><span className="rounded-full bg-slate-100 px-2 py-1">Confidence 94%</span><span className="rounded-full bg-slate-100 px-2 py-1">Manager approval required</span></div>{!approved && <button onClick={onApprove} className="mt-4 flex items-center gap-2 rounded-lg bg-[#174477] px-4 py-2.5 text-xs font-bold text-white"><CheckCircle2 size={14} /> Approve sample proposal</button>}</div></section><section className="rounded-2xl border border-slate-200 bg-white p-5"><SectionTitle title="Autonomy & safeguards" note="AI operates within explicit boundaries" /><div className="space-y-3">{[["Analyse guest requests","Automatic · allowlisted"],["Summarise shift operations","Automatic · read-only"],["Recommend staff assignment","Recommendation only"],["Escalate request priority","Manager approval"],["Collect or refund payments","Blocked for AI"],["Change staff permissions","Blocked for AI"]].map(([a,b],i)=><div key={a} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"><div className="text-xs font-semibold">{a}</div><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${i > 3 ? "bg-rose-50 text-rose-700" : i === 3 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{b}</span></div>)}</div><div className="mt-3 flex gap-2 rounded-xl bg-emerald-50 p-3 text-[10px] leading-relaxed text-emerald-800"><ShieldCheck size={15} className="shrink-0" /> Every proposed action is checked against tenant access, role permissions and policy before execution.</div></section></div>; }
