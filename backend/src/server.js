require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const db = require('./db');
const { auth } = require('./middleware');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('Set JWT_SECRET in backend/.env (at least 32 characters).'); process.exit(1);
}
const app = express();
app.use(helmet());
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5500,http://127.0.0.1:5500').split(',').map(x=>x.trim());
app.use(cors({ origin: (origin, callback) => { if (!origin || allowedOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):5500$/.test(origin)) return callback(null, true); return callback(new Error('Origin not allowed by CORS')); } }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }));

const signupSchema = z.object({ name:z.string().trim().min(1).max(100), email:z.string().trim().email().max(254), password:z.string().min(8).max(128), organisation:z.string().trim().max(120).optional() });
const loginSchema = z.object({ email:z.string().trim().email(), password:z.string().min(1).max(128) });
const projectSchema = z.object({
 title:z.string().trim().min(1).max(160), sourceText:z.string().min(1).max(30000), projectType:z.enum(['auto','website','app','logo','writing']).default('auto'),
 analysis:z.record(z.any()), brief:z.record(z.any()), checklist:z.array(z.record(z.any())), questions:z.array(z.record(z.any())), clientMessage:z.string().max(20000).optional().default(''), replyState:z.record(z.any()).optional().default({})
});
const updateSchema = z.object({ title:z.string().trim().min(1).max(160).optional(), sourceText:z.string().min(1).max(30000).optional(), projectType:z.enum(['auto','website','app','logo','writing']).optional(), analysis:z.record(z.any()).optional(), brief:z.record(z.any()).optional(), checklist:z.array(z.record(z.any())).optional(), questions:z.array(z.record(z.any())).optional(), clientMessage:z.string().max(20000).optional(), replyState:z.record(z.any()).optional() }).refine(x=>Object.keys(x).length>0);
const issue = (res, err) => res.status(400).json({ error: err.issues?.[0]?.message || 'Invalid request.' });
const tokenFor = user => jwt.sign({ sub:user.id, email:user.email }, process.env.JWT_SECRET, { expiresIn:'7d', issuer:'briefready' });
const publicUser = u => ({ id:u.id, name:u.name, email:u.email, organisation:u.organisation });
function getProject(id, userId) { return db.prepare('SELECT * FROM projects WHERE id=? AND user_id=?').get(id,userId); }
function unpack(p) { return { id:p.id, title:p.title, sourceText:p.source_text, projectType:p.project_type, analysis:JSON.parse(p.analysis_json), brief:JSON.parse(p.brief_json), checklist:JSON.parse(p.checklist_json), questions:JSON.parse(p.questions_json), clientMessage:p.client_message, replyState:JSON.parse(p.reply_state_json), createdAt:p.created_at, updatedAt:p.updated_at }; }
function saveProject(id, userId, data, create=false) {
 const existing = create ? null : getProject(id,userId);
 if (!create && !existing) return null;
 const merged = {
  title:data.title ?? existing?.title, sourceText:data.sourceText ?? existing?.source_text,
  projectType:data.projectType ?? existing?.project_type,
  analysis:data.analysis ?? JSON.parse(existing?.analysis_json || '{}'), brief:data.brief ?? JSON.parse(existing?.brief_json || '{}'),
  checklist:data.checklist ?? JSON.parse(existing?.checklist_json || '[]'), questions:data.questions ?? JSON.parse(existing?.questions_json || '[]'),
  clientMessage:data.clientMessage ?? existing?.client_message ?? '', replyState:data.replyState ?? JSON.parse(existing?.reply_state_json || '{}')
 };
 if (create) db.prepare(`INSERT INTO projects(id,user_id,title,source_text,project_type,analysis_json,brief_json,checklist_json,questions_json,client_message,reply_state_json) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(id,userId,merged.title,merged.sourceText,merged.projectType,JSON.stringify(merged.analysis),JSON.stringify(merged.brief),JSON.stringify(merged.checklist),JSON.stringify(merged.questions),merged.clientMessage,JSON.stringify(merged.replyState));
 else db.prepare(`UPDATE projects SET title=?,source_text=?,project_type=?,analysis_json=?,brief_json=?,checklist_json=?,questions_json=?,client_message=?,reply_state_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?`).run(merged.title,merged.sourceText,merged.projectType,JSON.stringify(merged.analysis),JSON.stringify(merged.brief),JSON.stringify(merged.checklist),JSON.stringify(merged.questions),merged.clientMessage,JSON.stringify(merged.replyState),id,userId);
 return unpack(getProject(id,userId));
}

app.get('/api/health', (_req,res)=>res.json({ status:'ok', service:'BriefReady API', time:new Date().toISOString() }));
app.post('/api/auth/signup', async (req,res)=>{
 const parsed=signupSchema.safeParse(req.body); if(!parsed.success) return issue(res,parsed.error);
 const {name,email,password,organisation}=parsed.data; const normalized=email.toLowerCase();
 if(db.prepare('SELECT id FROM users WHERE email=?').get(normalized)) return res.status(409).json({error:'An account with this email already exists.'});
 const user={id:randomUUID(),name,email:normalized,organisation:organisation||'My workspace'};
 const hash=await bcrypt.hash(password,12);
 db.prepare('INSERT INTO users(id,name,email,password_hash,organisation) VALUES(?,?,?,?,?)').run(user.id,user.name,user.email,hash,user.organisation);
 res.status(201).json({token:tokenFor(user),user:publicUser(user)});
});
app.post('/api/auth/login', async (req,res)=>{
 const parsed=loginSchema.safeParse(req.body); if(!parsed.success) return issue(res,parsed.error);
 const email=parsed.data.email.toLowerCase(), user=db.prepare('SELECT * FROM users WHERE email=?').get(email);
 if(!user || !(await bcrypt.compare(parsed.data.password,user.password_hash))) return res.status(401).json({error:'Invalid email or password.'});
 res.json({token:tokenFor(user),user:publicUser(user)});
});
app.get('/api/auth/me',auth,(req,res)=>{ const u=db.prepare('SELECT * FROM users WHERE id=?').get(req.user.sub); if(!u) return res.status(401).json({error:'Account not found.'}); res.json({user:publicUser(u)}); });
app.get('/api/projects',auth,(req,res)=>{ const rows=db.prepare('SELECT * FROM projects WHERE user_id=? ORDER BY updated_at DESC').all(req.user.sub); res.json({projects:rows.map(unpack)}); });
app.post('/api/projects',auth,(req,res)=>{ const parsed=projectSchema.safeParse(req.body); if(!parsed.success) return issue(res,parsed.error); const id=randomUUID(); const project=saveProject(id,req.user.sub,parsed.data,true); res.status(201).json({project}); });
app.get('/api/projects/:id',auth,(req,res)=>{ const p=getProject(req.params.id,req.user.sub); if(!p) return res.status(404).json({error:'Project not found.'}); res.json({project:unpack(p)}); });
app.patch('/api/projects/:id',auth,(req,res)=>{ const parsed=updateSchema.safeParse(req.body); if(!parsed.success) return issue(res,parsed.error); const project=saveProject(req.params.id,req.user.sub,parsed.data); if(!project) return res.status(404).json({error:'Project not found.'}); res.json({project}); });
app.delete('/api/projects/:id',auth,(req,res)=>{ const out=db.prepare('DELETE FROM projects WHERE id=? AND user_id=?').run(req.params.id,req.user.sub); if(!out.changes) return res.status(404).json({error:'Project not found.'}); res.json({success:true}); });
// Validate quote-backed findings before persisting: every accepted quote must exist verbatim in the source request.
app.post('/api/projects/:id/validate-evidence',auth,(req,res)=>{
 const p=getProject(req.params.id,req.user.sub); if(!p) return res.status(404).json({error:'Project not found.'});
 const body=z.object({findings:z.array(z.object({id:z.string().optional(),label:z.string(),q:z.string(),status:z.enum(['Confirmed','Unclear'])}))}).safeParse(req.body);
 if(!body.success) return issue(res,body.error);
 const checks=body.data.findings.map(f=>({...f,valid: f.q.length>0 && p.source_text.includes(f.q)}));
 res.json({checks,allValid:checks.every(x=>x.valid)});
});
app.use((err,_req,res,_next)=>{ console.error(err); res.status(500).json({error:'Unexpected server error.'}); });
const port=Number(process.env.PORT)||4000;
app.listen(port,()=>console.log(`BriefReady API listening at http://localhost:${port}`));
