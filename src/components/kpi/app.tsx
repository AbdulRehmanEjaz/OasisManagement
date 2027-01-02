"use client";
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Plus,RefreshCw,LogOut,LayoutDashboard,ClipboardList,Users,Pencil,Trash2,Eye} from 'lucide-react';
import type {Profile,Row} from '@/lib/client';
import {PROJECT,ACTIVITY_FIELDS,type DailyKpiReport} from '@/lib/kpi/config';
import {sortKpiReports,saudiDate} from '@/lib/kpi/calculations';
import WasteVolume from './waste-volume';
import DailyAccess from './daily-access';
import KpiImport from './import';
import FormEditor from './form-editor';
import type {FormSettings} from '@/lib/kpi/form-settings';
import SupervisorPanel from './supervisor';
import Overview,{number,dateLabel} from './overview';
import ReportForm from './report-form';
import Modal from '../modal';import {Button} from '../ui/button';import AccessManagement from '../access-management';
import { LgHeroBanner, LgShell, type LgNavGroup } from '@/components/ui/liquid-glass';
import { SessionGuard, clearTabSession } from '@/components/ui/session-guard';
type View='dashboard'|'reports'|'entry'|'users'|'edit';
export default function KpiApp({profile}:{profile:Profile}){
 const admin=profile.role==='admin',supervisor=profile.role==='supervisor';
 const [dailyAccess,setDailyAccess]=useState<Row[]>([]);
 const [settings,setSettings]=useState<FormSettings>({}),[submittedToday,setSubmittedToday]=useState(false),[view,setView]=useState<View>(supervisor?'entry':'dashboard'),[reports,setReports]=useState<DailyKpiReport[]>([]),[users,setUsers]=useState<Row[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[saved,setSaved]=useState(''),[form,setForm]=useState<DailyKpiReport|'new'|null>(null),[detail,setDetail]=useState<DailyKpiReport|null>(null),[deleting,setDeleting]=useState<DailyKpiReport|null>(null),[busy,setBusy]=useState(false),[page,setPage]=useState(0),[search,setSearch]=useState(''),[fromDate,setFromDate]=useState(''),[toDate,setToDate]=useState(''),[filterSupervisor,setFilterSupervisor]=useState(''),[reportOrder,setReportOrder]=useState<'activity'|'upload'>('activity');
 const load=useCallback(async(signal?:AbortSignal)=>{
  try{
   const getReports=async()=>{const all:DailyKpiReport[]=[];let cursor='';do{const response=await fetch('/api/kpi'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{cache:'no-store',signal});if(response.status===401){location.href='/kpi/login';return [];}const data=await response.json();if(!response.ok)throw new Error(data.error);if(!signal?.aborted){setSubmittedToday(Boolean(data.submittedToday));setDailyAccess(data.dailyAccess||[]);setSettings(data.formSettings||{});}all.push(...data.reports);cursor=data.nextCursor||'';}while(cursor);return all;};
   const getUsers=async()=>{if(!admin)return [];const response=await fetch('/api/access?dashboard=kpi',{cache:'no-store',signal});const data=await response.json();if(!response.ok)throw new Error(data.error);return data.data as Row[];};
   const [entries,directory]=await Promise.all([getReports(),getUsers()]);if(!signal?.aborted){setReports(entries);setUsers(directory);setError('');}
  }catch(e){if(!signal?.aborted)setError((e as Error).message);}finally{if(!signal?.aborted)setLoading(false);}
 },[admin]);
 useEffect(()=>{const abort=new AbortController();void load(abort.signal);const refresh=()=>{if(document.visibilityState==='visible')void load(abort.signal);};const timer=setInterval(refresh,30000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{abort.abort();clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[load]);
 const ordered=useMemo(()=>sortKpiReports(reports.filter(r=>(!fromDate||r.report_date>=fromDate)&&(!toDate||r.report_date<=toDate)&&(!filterSupervisor||r.supervisor_id===filterSupervisor)).filter(r=>`${r.location} ${r.supervisor_name||''} ${r.report_date}`.toLowerCase().includes(search.toLowerCase())),reportOrder),[reports,search,fromDate,toDate,filterSupervisor,reportOrder]);
 const pageCount=Math.max(1,Math.ceil(ordered.length/12)),currentPage=Math.min(page,pageCount-1),display=ordered.slice(currentPage*12,currentPage*12+12);
 async function onSaved(){setForm(null);setSaved('Daily report saved. KPI totals have been recalculated.');setView(supervisor?'reports':'dashboard');await load();}
 const role=admin?'Admin':supervisor?'Supervisor':'Viewer';
 if(supervisor)return <SessionGuard panel="kpi"><SupervisorPanel profile={profile} reports={reports} loading={loading} error={error} settings={settings} submittedToday={submittedToday} onSaved={async()=>{setLoading(true);await load();}}/></SessionGuard>;
 const kpiNavGroups: LgNavGroup[] = [
  { title: 'OVERVIEW', items: [{ id: 'dashboard', label: 'KPI Overview', icon: LayoutDashboard }] },
  { title: 'REPORTING', items: [{ id: 'reports', label: 'Daily Reports', icon: ClipboardList }] },
  ...(admin ? [{ title: 'ADMINISTRATION', items: [{ id: 'users', label: 'Users & PINs', icon: Users }, { id: 'edit', label: 'Form Editor', icon: Pencil }] }] : []),
 ];
 const todayReportsCount = reports.filter(r => r.report_date === saudiDate()).length;
 const uniqueLocations = new Set(reports.map(r => r.location).filter(Boolean)).size;
 const kpiLogout = async () => {
  try {
   clearTabSession('kpi');
   await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout', dashboard: 'kpi' }) });
   location.href = '/kpi/login';
  } catch (e) { setError((e as Error).message); }
 };
 return <SessionGuard panel="kpi"><LgShell
  activePanel="kpi"
  brandTitle="ADVACON KPIs"
  brandSub="OASIS ACTIVE FARMS"
  navGroups={kpiNavGroups}
  activeNavId={view}
  onSelectNav={(id) => setView(id as View)}
  userName={profile.full_name}
  userRole={`${role} Panel`}
  onLogout={kpiLogout}
  searchPlaceholder="Search farm location or date…"
  searchValue={search}
  onSearchChange={(val) => { setSearch(val); setPage(0); if (val.trim() && view === 'dashboard') setView('reports'); }}
  promoEyebrow="OASIS ACTIVE FARMS"
  promoTitle={`${reports.length} Reports · 13 Weeks`}
  promoActionLabel="Back to Operations Hub"
  promoHref="/"
 >
  <div className="lg-page-bar">
   <div className="lg-page-heading">
    <div className="lg-page-title-row">
     <h1>{view==='dashboard'?'Farm KPIs · Command Center':view==='reports'?'Daily Activity Reports':view==='users'?'KPI Users & PINs':'Form Settings'}</h1>
     <span className="lg-live-tag">LIVE · 2.0</span>
    </div>
    <p className="lg-page-subtitle">{dateLabel(PROJECT.start)} – {dateLabel(PROJECT.end)} · {PROJECT.timezone} · {PROJECT.weeks.length} reporting weeks</p>
   </div>
   <div className="lg-page-actions">
    <button type="button" className="lg-btn-glass" onClick={()=>void load()}><RefreshCw size={14}/>Refresh</button>
    {admin&&<button type="button" className="lg-btn-primary" onClick={()=>setForm('new')}><Plus size={15}/>Add Report</button>}
   </div>
  </div>
  {view==='dashboard'&&!loading&&<LgHeroBanner
   liveText="LIVE · OASIS ACTIVE FARMS KPI TRACKER"
   headline={`${reports.length} field reports synced across ${uniqueLocations} active zones`}
   subtitle={`${todayReportsCount} submitted today · Reporting period ${dateLabel(PROJECT.start)} – ${dateLabel(PROJECT.end)}`}
   rings={[
    { value: Math.min(100, reports.length > 0 ? Math.round((uniqueLocations / Math.max(1, uniqueLocations)) * 100) : 0), label: 'ZONES', color: '#044885' },
    { value: todayReportsCount > 0 ? 100 : 0, label: 'TODAY', color: '#16a34a' },
    { value: Math.min(100, Math.round((reports.length / Math.max(1, 92)) * 100)), label: 'COVERAGE', color: '#f59e0b' },
   ]}
  />}
  {error&&<p className="notice error" role="alert">{error}</p>}{saved&&<p className="notice" role="status">{saved}<button className="kpi-notice-dismiss" aria-label="Dismiss saved message" onClick={()=>setSaved('')}>×</button></p>}
  {loading?<div className="kpi-loading" role="status">Loading project reports…</div>:<>
   {view==='dashboard'&&!supervisor&&<Overview reports={reports} settings={settings} showActivity={admin}/>}
   {view==='entry'&&supervisor&&<section className="kpi-entry-welcome"><ClipboardList size={36}/><h2>Daily KPIs Tracker</h2><p>Submit the work completed on site today. Your reporting date is captured automatically in Saudi time.</p><p className="muted">Today: {dateLabel(saudiDate())} · {profile.full_name}</p><Button onClick={()=>setForm('new')}><Plus size={18}/>Start daily report</Button><button className="kpi-text-link" onClick={()=>setView('reports')}>View and correct my reports →</button></section>}
   {view==='edit'&&admin&&<FormEditor settings={settings} onSaved={load}/>}
   {view==='users'&&admin&&<><p className="muted">These users and PINs belong only to the KPI dashboard.</p><DailyAccess users={users} access={dailyAccess} onChange={load}/><AccessManagement profile={profile} loginPath="/kpi/login" onChange={()=>void load()}/></>}
   {view==='reports'&&<section className="kpi-report-list">{admin&&<KpiImport onImported={load}/>}<div className="kpi-list-heading"><div><h2>{supervisor?'My Daily Reports':'Daily Activity Reports'}</h2><p>{ordered.length} report{ordered.length===1?'':'s'} · {PROJECT.name}</p></div><label>Search location or date<input type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}} placeholder="Find a report…"/></label></div><div className="kpi-report-filters"><label>From date<input type="date" value={fromDate} max={toDate||undefined} onChange={e=>{setFromDate(e.target.value);setPage(0);}}/></label><label>To date<input type="date" value={toDate} min={fromDate||undefined} onChange={e=>{setToDate(e.target.value);setPage(0);}}/></label>{admin&&<label>Supervisor<select value={filterSupervisor} onChange={e=>{setFilterSupervisor(e.target.value);setPage(0);}}><option value="">All supervisors</option>{users.filter(u=>['admin','supervisor'].includes(u.role)).map(u=><option key={u.id} value={u.id}>{u.full_name}</option>)}</select></label>}<button type="button" onClick={()=>{setFromDate('');setToDate('');setFilterSupervisor('');setSearch('');setPage(0);}}>Clear filters</button><label>Sort by<select value={reportOrder} onChange={e=>{setReportOrder(e.target.value as 'activity'|'upload');setPage(0);}}><option value="activity">Activity date · newest first</option><option value="upload">Upload date · newest first</option></select></label><span>Reporting uses activity dates from your file.</span></div><div className="kpi-table-scroll"><table><thead><tr><th>Activity date</th>{(admin||supervisor)&&<th>Supervisor</th>}<th>Location</th><th>Irrigated trees</th><th>Pruned trees</th><th>Composted trees</th><th>Cleaned ha</th><th>Actions</th></tr></thead><tbody>{display.map(r=><tr key={r.id}><td>{dateLabel(r.report_date)}{r.source==='excel'&&<small style={{display:'block'}}>{String((r.import_metadata as {time?:string})?.time||'')}</small>}</td>{(admin||supervisor)&&<td>{String(r.supervisor_name||'—')}</td>}<td>{String(r.location)}</td><td>{number(Number(r.trees_irrigated)||0)}</td><td>{number((Number(r.date_palm_pruning)||0)+(Number(r.tree_pruning)||0))}</td><td>{number(Number(r.compost_fertilization)||0)}</td><td>{number(Number(r.cleaned_area_ha)||0)}</td><td><div className="kpi-row-actions"><button aria-label={`View report ${r.id}`} onClick={()=>setDetail(r)}><Eye size={17}/></button>{(admin||supervisor)&&<button aria-label={`Edit report ${r.id}`} onClick={()=>setForm(r)}><Pencil size={17}/></button>}{admin&&<button aria-label={`Delete report ${r.id}`} onClick={()=>setDeleting(r)}><Trash2 size={17}/></button>}</div></td></tr>)}</tbody></table></div>{!ordered.length&&<div className="kpi-empty"><ClipboardList size={32}/><h3>{reports.length?'No matching reports':'No daily reports yet'}</h3><p>{supervisor?'Your submitted reports will appear here.':admin?'Enter daily or historical reports to begin tracking real achievement.':'Project achievement starts at zero until reports are entered.'}</p></div>}<footer className="kpi-list-footer"><button disabled={currentPage===0} onClick={()=>setPage(v=>Math.max(0,v-1))}>Previous</button><span>Page {currentPage+1} of {pageCount}</span><button disabled={currentPage+1>=pageCount} onClick={()=>setPage(v=>v+1)}>Next</button></footer></section>}
  </>}
  {form&&<ReportForm settings={settings} profile={profile} supervisors={users.filter(u=>u.is_active&&['admin','supervisor'].includes(u.role))} record={form==='new'?undefined:form} onClose={()=>setForm(null)} onSaved={()=>void onSaved()}/>}
  {detail&&<Modal title="Daily KPI Report" wide onClose={()=>setDetail(null)}><div className="kpi-detail-meta"><strong>{dateLabel(detail.report_date)}</strong><span>{String(detail.location)}</span>{(admin||supervisor)&&<span>Supervisor: {String(detail.supervisor_name)}</span>}</div><dl className="kpi-detail-grid">{ACTIVITY_FIELDS.map(f=><div key={f.key}><dt>{f.label}</dt><dd>{f.key==='dayna_trips'||f.key==='truck_trips'?<WasteVolume report={detail} field={f.key}/>:<>{number(Number(detail[f.key])||0)} {f.unit}</>}</dd></div>)}{Object.entries((detail.custom_fields||{}) as Record<string,string>).map(([key,value])=><div key={key}><dt>{settings.custom?.find(f=>f.id===key)?.en||'Additional field'}</dt><dd>{value}</dd></div>)}</dl><p>{String(detail.notes||'No notes.')}</p>{detail.source==='excel'&&<section className="kpi-import-provenance"><strong>Imported from Excel</strong><p>Original time: {String((detail.import_metadata as Record<string,unknown>)?.time||'Not provided')}</p><p dir="auto">Original GPS: {String((detail.import_metadata as Record<string,unknown>)?.gps||'Not provided')} · Excel source, not hardware verified</p>{admin&&<p dir="auto">Source supervisor: {String((detail.import_metadata as Record<string,unknown>)?.supervisorName||'')} · Row {String((detail.import_metadata as Record<string,unknown>)?.row||'')}</p>}</section>}<p className="muted">Record created: {String(detail.created_at)}<br/>Last updated: {String(detail.updated_at)}</p>{(admin||supervisor)&&<Button onClick={()=>{setForm(detail);setDetail(null);}}>Edit report</Button>}</Modal>}
  {deleting&&<Modal title="Delete daily report?" onClose={()=>setDeleting(null)}><p>Remove the activity for {dateLabel(deleting.report_date)} at {String(deleting.location)} from KPI totals? Its history is retained for audit.</p>{error&&<p role="alert" className="notice error">{error}</p>}<div className="form-footer"><Button variant="outline" disabled={busy} onClick={()=>setDeleting(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{const response=await fetch('/api/kpi',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',id:deleting.id})});const data=await response.json();if(!response.ok)throw new Error(data.error);setDeleting(null);setSaved('Report deleted. KPI totals recalculated.');await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{busy?'Deleting…':'Delete report'}</Button></div></Modal>}
  <footer className="kpi-app-footer">©AbdulRehman Ejaz - ADVACON Co. Ltd.®</footer>
 </LgShell></SessionGuard>;
}
