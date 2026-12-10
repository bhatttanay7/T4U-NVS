require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
const pgPool = new Pool({
  connectionString: process.env.DATABASE_URL || undefined,
  host: process.env.DATABASE_URL ? undefined : (process.env.PGHOST || 'localhost'),
  port: process.env.DATABASE_URL ? undefined : Number(process.env.PGPORT || 5432),
  user: process.env.DATABASE_URL ? undefined : (process.env.PGUSER || 'postgres'),
  password: process.env.DATABASE_URL ? undefined : process.env.PGPASSWORD,
  database: process.env.DATABASE_URL ? undefined : (process.env.PGDATABASE || 'nvs_t4u_db'),
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : undefined,
  max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000
});
// Preserve the existing query-result shape while translating placeholders and
// returning keys only from tables whose IDs the routes consume.
const pgSql = (statement) => statement
  .replace(/INSERT INTO conversations\(\) VALUES\(\)/gi, 'INSERT INTO conversations DEFAULT VALUES')
  .replace(/INSERT IGNORE INTO friends\(user_low,user_high\) VALUES\(\?,\?\)/gi, 'INSERT INTO friends(user_low,user_high) VALUES(?,?) ON CONFLICT (user_low,user_high) DO NOTHING')
  .replace(/\?/g, (_, offset) => `$${pgSql.placeholderIndex++}`)
  .replace(/\bTRUE\b/gi, '1').replace(/\bFALSE\b/gi, '0');
const runQuery = async (executor, statement, values = []) => {
  let sql = statement;
  pgSql.placeholderIndex = 1;
  sql = pgSql(sql);
  const insertTable = sql.match(/^\s*INSERT\s+INTO\s+([a-z_]+)/i)?.[1]?.toLowerCase();
  if (['users','theme_submissions','shops','conversations','messages','reviews'].includes(insertTable) && !/\bRETURNING\b/i.test(sql)) sql += ' RETURNING id';
  const result = await executor.query(sql, values.map(value => typeof value === 'boolean' ? Number(value) : value));
  if (result.command === 'SELECT') return [result.rows, result.fields];
  return [{ insertId: result.rows?.[0]?.id, affectedRows: result.rowCount }, result.fields];
};
const pool = {
  query: (sql, values) => runQuery(pgPool, sql, values),
  getConnection: async () => {
    const client = await pgPool.connect();
    return { query: (sql, values) => runQuery(client, sql, values), beginTransaction: () => client.query('BEGIN'), commit: () => client.query('COMMIT'), rollback: () => client.query('ROLLBACK'), release: () => client.release() };
  }
};
const JWT_SECRET = process.env.JWT_SECRET || 'local-development-only-change-this-secret';
const MASTER_ADMIN_EMAIL = String(process.env.MASTER_ADMIN_EMAIL || '').trim().toLowerCase();
const MASTER_ADMIN_PASSWORD = String(process.env.MASTER_ADMIN_PASSWORD || '');
const masterPasswordHash = MASTER_ADMIN_PASSWORD ? bcrypt.hashSync(MASTER_ADMIN_PASSWORD, 12) : null;
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) throw new Error('Set JWT_SECRET in production before starting the server.');
const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({ destination: uploadDir, filename: (_, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname).toLowerCase()}`) }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});
app.use('/uploads', express.static(uploadDir));
const NAVSARI = { lat: [20.91, 21.01], lng: [72.88, 72.98] };
const inNavsari = (lat, lng) => Number.isFinite(+lat) && Number.isFinite(+lng) && +lat >= NAVSARI.lat[0] && +lat <= NAVSARI.lat[1] && +lng >= NAVSARI.lng[0] && +lng <= NAVSARI.lng[1];
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const createNotification = async ({ userId, actorUserId = null, type, title, body, href, relatedId = null }) => { if (!userId || Number(userId) === Number(actorUserId)) return; await pool.query('INSERT INTO notifications(user_id,actor_user_id,notification_type,title,body,href,related_id) VALUES(?,?,?,?,?,?,?)',[userId,actorUserId,type,title.slice(0,160),body.slice(0,500),href.slice(0,240),relatedId]); };
const publicUser = user => ({ id: user.id, display_name: user.display_name, email: user.email, home_city: user.home_city, bio: user.bio, avatar_url: user.avatar_url, discoverable: Boolean(user.discoverable), account_type: user.account_type || 'user' });

const authenticate = asyncRoute(async (req, res, next) => {
  const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.account_type === 'master_admin' && MASTER_ADMIN_EMAIL && payload.email === MASTER_ADMIN_EMAIL) {
      req.user = { id: null, display_name: 'Master Admin', email: MASTER_ADMIN_EMAIL, home_city: 'Navsari', account_type: 'master_admin', discoverable: false };
      return next();
    }
    const [[user]] = await pool.query("SELECT id,display_name,email,home_city,bio,avatar_url,discoverable,account_type FROM users WHERE id=? AND is_registered=1", [payload.sub]);
    if (!user) return res.status(401).json({ error: 'This account is no longer available. Please log in again.' });
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') return res.status(401).json({ error: 'Your session expired. Please log in again.' });
    throw error;
  }
});
const signIn = user => jwt.sign({ sub: user.id, account_type: user.account_type || 'user' }, JWT_SECRET, { expiresIn: '7d' });
const requireMenuAccess = menuKey => asyncRoute(async(req,res,next)=>{
  if(req.user.account_type==='master_admin')return next();
  const role=req.user.account_type==='admin'?'admin':req.user.account_type==='owner'?'owner':'user';
  const [[item]]=await pool.query('SELECT show_user,show_owner,show_admin,show_master_admin FROM menu_items WHERE menu_key=?',[menuKey]);
  if(!item||!item['show_'+role])return res.status(403).json({error:'This page is currently inactive for your account. An administrator can enable it in Menu Master.'});
  next();
});
const customThemeInput = body => {
  const theme_name=String(body.theme_name||'My tea blend').trim().slice(0,80)||'My tea blend';
  const colors={color_primary:String(body.color_primary||''),color_secondary:String(body.color_secondary||''),color_accent:String(body.color_accent||''),color_soft:String(body.color_soft||'')};
  if(Object.values(colors).some(c=>!/^#[0-9a-fA-F]{6}$/.test(c)))throw Object.assign(new Error('Choose a valid color for all four theme colors.'),{status:400});
  return {theme_name,...colors};
};

app.get('/api/health', asyncRoute(async (_, res) => { await pool.query('SELECT 1'); res.json({ ok: true, city: 'Navsari' }); }));

app.post('/api/auth/register', upload.single('avatar'), asyncRoute(async (req, res) => {
  const name=String(req.body.display_name||'').trim().slice(0,100),email=String(req.body.email||'').trim().toLowerCase(),password=String(req.body.password||''),bio=String(req.body.bio||'').trim().slice(0,240),discoverable=req.body.discoverable==='false'||req.body.discoverable===false?0:1,accountType=['user','owner'].includes(req.body.account_type)?req.body.account_type:'user',avatarUrl=req.file?'/uploads/'+req.file.filename:null;
  const discardAvatar=()=>{if(req.file&&fs.existsSync(req.file.path))fs.unlinkSync(req.file.path)};
  if(name.length<2){discardAvatar();return res.status(400).json({error:'Enter a name with at least 2 characters.'})}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){discardAvatar();return res.status(400).json({error:'Enter a valid email address.'})}
  if(password.length<8){discardAvatar();return res.status(400).json({error:'Password must be at least 8 characters.'})}
  const password_hash=await bcrypt.hash(password,12);
  try{const [result]=await pool.query("INSERT INTO users(display_name,email,password_hash,account_type,home_city,bio,avatar_url,is_registered,discoverable) VALUES(?,?,?,?,'Navsari',?,?,1,?)",[name,email,password_hash,accountType,bio,avatarUrl,discoverable]);const user={id:result.insertId,display_name:name,email,home_city:'Navsari',bio,avatar_url:avatarUrl,discoverable:Boolean(discoverable),account_type:accountType};res.status(201).json({token:signIn(user),user})}
  catch(error){discardAvatar();if(error.code==='23505'||error.code==='ER_DUP_ENTRY')return res.status(409).json({error:'An account already uses this email and account type. Try logging in.'});throw error}
}));
app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const accountType = ['user', 'owner', 'admin'].includes(req.body.account_type) ? req.body.account_type : 'user';
  const [[masterCredential]]=MASTER_ADMIN_EMAIL&&email===MASTER_ADMIN_EMAIL?await pool.query('SELECT password_hash FROM master_admin_credentials WHERE id=1').catch(()=>[[]]):[[]];
  const currentMasterHash=masterCredential?.password_hash||masterPasswordHash;
  if (accountType === 'admin' && MASTER_ADMIN_EMAIL && email === MASTER_ADMIN_EMAIL && currentMasterHash && await bcrypt.compare(password, currentMasterHash)) {
    const user = { id: 'master', display_name: 'Master Admin', email, home_city: 'Navsari', account_type: 'master_admin', discoverable: false };
    return res.json({ token: jwt.sign({ sub: 'master', email, account_type: 'master_admin' }, JWT_SECRET, { expiresIn: '7d' }), user });
  }
  const [[user]] = await pool.query('SELECT id,display_name,email,password_hash,home_city,bio,avatar_url,discoverable,account_type FROM users WHERE email=? AND is_registered=1 AND account_type=?', [email, accountType]);
  if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
    const [otherAccounts] = await pool.query('SELECT account_type,password_hash FROM users WHERE email=? AND is_registered=1 ORDER BY id', [email]);
    for (const otherAccount of otherAccounts) {
      if (otherAccount.account_type !== accountType && otherAccount.password_hash && await bcrypt.compare(password, otherAccount.password_hash)) {
        return res.status(409).json({ error: `This email is registered as a ${otherAccount.account_type} account.`, code: 'ACCOUNT_TYPE_MISMATCH', account_type: otherAccount.account_type });
      }
    }
    if (accountType !== 'admin' && MASTER_ADMIN_EMAIL && email === MASTER_ADMIN_EMAIL && currentMasterHash && await bcrypt.compare(password, currentMasterHash)) {
      return res.status(409).json({ error: 'This email is registered as a master_admin account.', code: 'ACCOUNT_TYPE_MISMATCH', account_type: 'master_admin' });
    }
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  res.json({ token: signIn(user), user: publicUser(user) });
}));
app.get('/api/auth/me', authenticate, (req, res) => res.json(publicUser(req.user)));
app.post('/api/admin/admins', authenticate, requireMenuAccess('admin-accounts'), asyncRoute(async (req,res) => {
  const email=String(req.body.email||'').trim().toLowerCase(), password=String(req.body.password||''), name=String(req.body.display_name||'Administrator').trim().slice(0,100);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<8) return res.status(400).json({error:'Enter a valid email and a password of at least 8 characters.'});
  try { const hash=await bcrypt.hash(password,12); const [r]=await pool.query("INSERT INTO users(display_name,email,password_hash,account_type,home_city,is_registered,discoverable) VALUES(?,?,?,'admin','Navsari',1,0)",[name,email,hash]); res.status(201).json({id:r.insertId,email,display_name:name,account_type:'admin'}); }
  catch(e){if(e.code==='23505'||e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'An account already uses this email and account type.'});throw e;}
}));
app.get('/api/admin/admins', authenticate, requireMenuAccess('admin-accounts'), asyncRoute(async (_,res)=>{const [rows]=await pool.query("SELECT id,display_name,email,created_at FROM users WHERE account_type='admin' ORDER BY created_at DESC");res.json(rows)}));
const MENU_KEYS=new Set(['home','find-tea','find-company','franchises','theme','admin-accounts','admin','owner','me','messages','notifications','menu-master']);
app.get('/api/menu', asyncRoute(async(_,res)=>{const [rows]=await pool.query('SELECT menu_key,label,path,sort_order,show_user,show_owner,show_admin,show_master_admin FROM menu_items ORDER BY sort_order,menu_key');res.json(rows)}));
app.put('/api/admin/menu', authenticate, requireMenuAccess('menu-master'), asyncRoute(async(req,res)=>{const items=req.body.items;if(!Array.isArray(items)||items.length!==MENU_KEYS.size) return res.status(400).json({error:'Submit every menu item exactly once.'});const keys=new Set();for(const [index,item] of items.entries()){if(!item||!MENU_KEYS.has(item.menu_key)||keys.has(item.menu_key))return res.status(400).json({error:'Menu items contain an unknown or duplicate page.'});keys.add(item.menu_key);for(const role of ['user','owner','admin','master_admin'])if(typeof item['show_'+role]!=='boolean')return res.status(400).json({error:'Choose active or inactive for every account type.'});}if(keys.size!==MENU_KEYS.size)return res.status(400).json({error:'Submit every menu item exactly once.'});const conn=await pool.getConnection();try{await conn.beginTransaction();for(const [index,item] of items.entries())await conn.query('UPDATE menu_items SET sort_order=?,show_user=?,show_owner=?,show_admin=?,show_master_admin=? WHERE menu_key=?',[index+1,item.show_user,item.show_owner,item.show_admin,item.show_master_admin,item.menu_key]);await conn.commit()}catch(e){await conn.rollback();throw e}finally{conn.release()}const [rows]=await pool.query('SELECT menu_key,label,path,sort_order,show_user,show_owner,show_admin,show_master_admin FROM menu_items ORDER BY sort_order,menu_key');res.json(rows)}));
app.get('/api/themes/private', authenticate, requireMenuAccess('theme'), asyncRoute(async(req,res)=>{const [[row]]=await pool.query('SELECT theme_name,color_primary,color_secondary,color_accent,color_soft FROM user_custom_themes WHERE user_id=?',[req.user.id]);res.json(row||null)}));
app.put('/api/themes/private', authenticate, requireMenuAccess('theme'), asyncRoute(async(req,res)=>{const t=customThemeInput(req.body);await pool.query(`INSERT INTO user_custom_themes(user_id,theme_name,color_primary,color_secondary,color_accent,color_soft) VALUES(?,?,?,?,?,?) ON CONFLICT (user_id) DO UPDATE SET theme_name=EXCLUDED.theme_name,color_primary=EXCLUDED.color_primary,color_secondary=EXCLUDED.color_secondary,color_accent=EXCLUDED.color_accent,color_soft=EXCLUDED.color_soft,updated_at=CURRENT_TIMESTAMP`,[req.user.id,t.theme_name,t.color_primary,t.color_secondary,t.color_accent,t.color_soft]);res.json(t)}));
app.get('/api/themes/community', asyncRoute(async(_,res)=>{const [rows]=await pool.query("SELECT id,theme_name,color_primary,color_secondary,color_accent,color_soft,created_at FROM theme_submissions WHERE status='approved' ORDER BY reviewed_at DESC,created_at DESC");res.json(rows)}));
app.post('/api/theme-submissions', authenticate, requireMenuAccess('theme'), asyncRoute(async(req,res)=>{const t=customThemeInput(req.body);const [result]=await pool.query("INSERT INTO theme_submissions(user_id,theme_name,color_primary,color_secondary,color_accent,color_soft,status,is_seen) VALUES(?,?,?,?,?,?,'pending',TRUE)",[req.user.id,t.theme_name,t.color_primary,t.color_secondary,t.color_accent,t.color_soft]);res.status(201).json({id:result.insertId,status:'pending',message:'Your theme is in the admin approval queue.'})}));
app.get('/api/theme-submissions/mine', authenticate, asyncRoute(async(req,res)=>{if(!req.user.id)return res.json([]);const [rows]=await pool.query('SELECT id,theme_name,status,review_note,is_seen,created_at,reviewed_at FROM theme_submissions WHERE user_id=? ORDER BY created_at DESC',[req.user.id]);res.json(rows)}));
app.post('/api/theme-submissions/seen', authenticate, asyncRoute(async(req,res)=>{if(req.user.id)await pool.query('UPDATE theme_submissions SET is_seen=TRUE WHERE user_id=?',[req.user.id]);res.json({ok:true})}));
app.get('/api/admin/themes', authenticate, requireMenuAccess('admin'), asyncRoute(async(_,res)=>{const [rows]=await pool.query(`SELECT t.id,t.theme_name,t.color_primary,t.color_secondary,t.color_accent,t.color_soft,t.created_at,u.display_name,u.email FROM theme_submissions t JOIN users u ON u.id=t.user_id WHERE t.status='pending' ORDER BY t.created_at`);res.json(rows)}));
app.post('/api/admin/themes/:id/review', authenticate, requireMenuAccess('admin'), asyncRoute(async(req,res)=>{const status=['approved','rejected'].includes(req.body.status)?req.body.status:null;if(!status)return res.status(400).json({error:'Choose approve or reject.'});const [[row]]=await pool.query("SELECT id FROM theme_submissions WHERE id=? AND status='pending'",[req.params.id]);if(!row)return res.status(404).json({error:'This theme is no longer awaiting review.'});await pool.query('UPDATE theme_submissions SET status=?,review_note=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,is_seen=FALSE WHERE id=?',[status,String(req.body.review_note||'').trim().slice(0,500)||null,req.user.id,row.id]);res.json({status})}));
app.patch('/api/auth/profile', authenticate, upload.single('avatar'), asyncRoute(async(req,res)=>{
  const displayName=typeof req.body.display_name==='string'?req.body.display_name.trim().slice(0,100):req.user.display_name;
  const bio=typeof req.body.bio==='string'?req.body.bio.trim().slice(0,240):req.user.bio;
  const discoverableValue=req.body.discoverable;const discoverable=discoverableValue===undefined?Number(req.user.discoverable):Number(discoverableValue===true||discoverableValue==='true');
  if(displayName.length<2){if(req.file)fs.unlinkSync(req.file.path);return res.status(400).json({error:'Your name must contain at least 2 characters.'})}
  const avatarUrl=req.file?'/uploads/'+req.file.filename:req.user.avatar_url;
  await pool.query('UPDATE users SET display_name=?,bio=?,discoverable=?,avatar_url=? WHERE id=?',[displayName,bio,discoverable,avatarUrl,req.user.id]);
  res.json({...publicUser(req.user),display_name:displayName,bio,discoverable:Boolean(discoverable),avatar_url:avatarUrl});
}));
app.post('/api/auth/password', authenticate, requireMenuAccess('me'), asyncRoute(async(req,res)=>{
  const currentPassword=String(req.body.current_password||''),newPassword=String(req.body.new_password||'');
  if(newPassword.length<8)return res.status(400).json({error:'Choose a new password with at least 8 characters.'});
  if(req.user.account_type==='master_admin'){
    const [[saved]]=await pool.query('SELECT password_hash FROM master_admin_credentials WHERE id=1').catch(()=>[[]]);
    const currentMasterHash=saved?.password_hash||masterPasswordHash;
    if(!MASTER_ADMIN_EMAIL||!currentMasterHash||!await bcrypt.compare(currentPassword,currentMasterHash))return res.status(400).json({error:'Your current password is incorrect.'});
    await pool.query('INSERT INTO master_admin_credentials(id,password_hash) VALUES(1,?) ON CONFLICT (id) DO UPDATE SET password_hash=EXCLUDED.password_hash,updated_at=CURRENT_TIMESTAMP',[await bcrypt.hash(newPassword,12)]);
    return res.json({ok:true,message:'Password changed successfully.'});
  }
  const [[account]]=await pool.query('SELECT password_hash FROM users WHERE id=?',[req.user.id]);
  if(!account||!await bcrypt.compare(currentPassword,account.password_hash))return res.status(400).json({error:'Your current password is incorrect.'});
  await pool.query('UPDATE users SET password_hash=? WHERE id=?',[await bcrypt.hash(newPassword,12),req.user.id]);
  res.json({ok:true,message:'Password changed successfully.'});
}));

app.get('/api/shops', asyncRoute(async (req, res) => {
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1),pageSize=Math.min(24,Math.max(1,Number.parseInt(req.query.pageSize,10)||12)),offset=(page-1)*pageSize,search=String(req.query.search||'').trim().slice(0,100),term='%'+search+'%';
  const [[count]]=await pool.query("SELECT COUNT(*) total FROM shops WHERE city='Navsari' AND approval_status='approved' AND is_demo=0 AND (?='' OR name ILIKE ? OR area ILIKE ? OR address ILIKE ?)",[search,term,term,term]);
  const [rows] = await pool.query(`SELECT s.*, f.name franchise_name,f.city_list,
    COALESCE(AVG(r.rating),0) t4u_rating,COUNT(DISTINCT r.id) review_count,
    p.external_rating,p.rating_platform_count
    FROM shops s LEFT JOIN franchises f ON f.id=s.franchise_id
    LEFT JOIN reviews r ON r.shop_id=s.id
    LEFT JOIN (SELECT shop_id,AVG(rating) external_rating,COUNT(*) rating_platform_count FROM shop_platform_ratings GROUP BY shop_id) p ON p.shop_id=s.id
    WHERE s.city='Navsari' AND s.approval_status='approved' AND s.is_demo=0 AND (?='' OR s.name ILIKE ? OR s.area ILIKE ? OR s.address ILIKE ?) GROUP BY s.id,f.id,p.external_rating,p.rating_platform_count ORDER BY s.name LIMIT ? OFFSET ?`,[search,term,term,term,pageSize,offset]);
  res.json({items:rows,total:Number(count.total),page,pageSize,totalPages:Math.ceil(Number(count.total)/pageSize)});
}));
app.get('/api/shops/:id', asyncRoute(async (req, res) => {
  const [[shop]] = await pool.query(`SELECT s.*,f.name franchise_name,f.city_list,COALESCE(AVG(r.rating),0) t4u_rating,COUNT(DISTINCT r.id) review_count,
    (SELECT AVG(rating) FROM shop_platform_ratings WHERE shop_id=s.id) external_rating
    FROM shops s LEFT JOIN franchises f ON f.id=s.franchise_id LEFT JOIN reviews r ON r.shop_id=s.id
    WHERE s.id=? AND s.city='Navsari' AND s.approval_status='approved' AND s.is_demo=0 GROUP BY s.id,f.id`, [req.params.id]);
  if (!shop) return res.status(404).json({ error: 'Shop not found in Navsari.' });
  const [reviews] = await pool.query(`SELECT r.id,r.rating,r.body,r.created_at,COALESCE(u.display_name,'Tea lover') author_name,
    rr.body owner_reply,rr.updated_at reply_updated_at,owner.display_name owner_name
    FROM reviews r LEFT JOIN users u ON u.id=r.user_id LEFT JOIN review_replies rr ON rr.review_id=r.id
    LEFT JOIN users owner ON owner.id=rr.owner_user_id WHERE r.shop_id=? ORDER BY r.created_at DESC`, [shop.id]);
  const [images] = await pool.query('SELECT i.id,i.image_url,i.caption,i.created_at,u.display_name author_name FROM shop_images i JOIN users u ON u.id=i.user_id WHERE i.shop_id=? ORDER BY i.created_at DESC', [shop.id]);
  const [platform_ratings] = await pool.query('SELECT platform_name,rating,review_count,source_url,checked_at FROM shop_platform_ratings WHERE shop_id=? ORDER BY platform_name', [shop.id]);
  res.json({ ...shop, city_list: typeof shop.city_list === 'string' ? JSON.parse(shop.city_list) : shop.city_list, reviews, images, platform_ratings });
}));
app.get('/api/franchises', asyncRoute(async (_, res) => {
  const [rows] = await pool.query(`SELECT f.*,
    (SELECT AVG(r.rating) FROM reviews r JOIN shops s ON s.id=r.shop_id WHERE s.franchise_id=f.id AND s.city='Navsari') t4u_rating,
    (SELECT COUNT(r.id) FROM reviews r JOIN shops s ON s.id=r.shop_id WHERE s.franchise_id=f.id AND s.city='Navsari') review_count,
    (SELECT COUNT(DISTINCT s.id) FROM shops s WHERE s.franchise_id=f.id AND s.city='Navsari' AND s.approval_status='approved' AND s.is_demo=0) shop_count,
    (SELECT AVG(pr.rating) FROM shop_platform_ratings pr JOIN shops s ON s.id=pr.shop_id WHERE s.franchise_id=f.id AND s.city='Navsari' AND s.approval_status='approved' AND s.is_demo=0) external_average,
    (SELECT COUNT(pr.id) FROM shop_platform_ratings pr JOIN shops s ON s.id=pr.shop_id WHERE s.franchise_id=f.id AND s.city='Navsari' AND s.approval_status='approved' AND s.is_demo=0) platform_count
    FROM franchises f WHERE EXISTS(SELECT 1 FROM shops s WHERE s.franchise_id=f.id AND s.city='Navsari' AND s.approval_status='approved' AND s.is_demo=0)
    ORDER BY external_average DESC`);
  for (const f of rows) {
    f.city_list = typeof f.city_list === 'string' ? JSON.parse(f.city_list) : f.city_list;
  const [outlets] = await pool.query("SELECT id,name,address,area,phone,directions_url FROM shops WHERE franchise_id=? AND approval_status='approved' AND is_demo=0 ORDER BY name", [f.id]);
    f.outlets = outlets;
  const [ratings] = await pool.query("SELECT p.platform_name,p.rating,p.review_count,p.source_url,p.checked_at FROM shop_platform_ratings p JOIN shops s ON s.id=p.shop_id WHERE s.franchise_id=? AND s.approval_status='approved' AND s.is_demo=0 ORDER BY s.name,p.platform_name", [f.id]);
    f.platform_ratings = ratings;
  }
  res.json(rows);
}));
const ownerThemes = new Set(['masala','green','black','kahwa','ginger','lemon']);
const ownerShopInput = body => {
  const name=String(body.name||'').trim().slice(0,160), address=String(body.address||'').trim().slice(0,300), area=String(body.area||'').trim().slice(0,100);
  const latitude=Number(body.latitude), longitude=Number(body.longitude), isFranchise=Boolean(body.is_franchise), franchiseId=body.franchise_id?Number(body.franchise_id):null;
  const phone=String(body.phone||'').trim().slice(0,30), description=String(body.description||'').trim().slice(0,2000), theme=String(body.owner_theme_key||'').trim();
  if(name.length<2||address.length<5||area.length<2)throw Object.assign(new Error('Enter the shop name, full address and Navsari area.'),{status:400});
  if(!inNavsari(latitude,longitude))throw Object.assign(new Error('Shop location must be within Navsari city.'),{status:400});
  if(isFranchise&&!franchiseId)throw Object.assign(new Error('Choose the franchise brand for this shop.'),{status:400});
  if(franchiseId&&!isFranchise)throw Object.assign(new Error('Mark this shop as a franchise to select a brand.'),{status:400});
  if(theme&&!ownerThemes.has(theme))throw Object.assign(new Error('Choose one of the available tea themes.'),{status:400});
  return {name,address,area,latitude,longitude,phone,description,isFranchise,franchiseId,theme:theme||null};
};
const shopDirections = shop => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${shop.name}, ${shop.address}, Navsari, Gujarat`)}`;
app.get('/api/owner/shops', authenticate, requireMenuAccess('owner'), asyncRoute(async(req,res)=>{
  const [rows]=await pool.query(`SELECT s.*,f.name franchise_name,COALESCE(AVG(r.rating),0) t4u_rating,COUNT(DISTINCT r.id) review_count
    FROM shops s LEFT JOIN franchises f ON f.id=s.franchise_id LEFT JOIN reviews r ON r.shop_id=s.id
    WHERE s.owner_user_id=? AND s.city='Navsari' AND s.is_demo=0 GROUP BY s.id,f.id ORDER BY s.created_at DESC`,[req.user.id]);
  res.json(rows);
}));
app.get('/api/admin/shops/pending', authenticate, requireMenuAccess('admin'), asyncRoute(async(_,res)=>{const [rows]=await pool.query("SELECT s.id,s.name,s.address,s.area,s.latitude,s.longitude,s.phone,s.description,s.is_franchise,s.created_at,s.approval_status,u.display_name owner_name,u.email owner_email,f.name franchise_name FROM shops s LEFT JOIN users u ON u.id=s.owner_user_id LEFT JOIN franchises f ON f.id=s.franchise_id WHERE s.approval_status='pending' AND s.is_demo=0 ORDER BY s.created_at");res.json(rows)}));
app.post('/api/admin/shops/:id/review', authenticate, requireMenuAccess('admin'), asyncRoute(async(req,res)=>{const status=['approved','rejected'].includes(req.body.status)?req.body.status:null;if(!status)return res.status(400).json({error:'Choose approve or reject.'});const note=String(req.body.note||'').trim().slice(0,500)||null;const [[shop]]=await pool.query("SELECT id,name,owner_user_id FROM shops WHERE id=? AND approval_status='pending' AND is_demo=0",[req.params.id]);if(!shop)return res.status(404).json({error:'This shop is no longer waiting for approval.'});await pool.query('UPDATE shops SET approval_status=?,approval_note=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?',[status,note,req.user.id,shop.id]);if(shop.owner_user_id)try{await createNotification({userId:shop.owner_user_id,actorUserId:req.user.id,type:'shop_review',title:status==='approved'?'Your shop listing is approved':'Your shop listing needs changes',body:status==='approved'?shop.name+' is now visible in Find Tea.':note||shop.name+' was not approved. Please update your listing and contact support.',href:'/owner',relatedId:shop.id})}catch(e){console.error('Could not create shop decision notification:',e.message)}res.json({status,message:status==='approved'?'Shop listing approved.':'Shop listing rejected.'})}));
app.get('/api/owner/franchises', authenticate, requireMenuAccess('owner'), asyncRoute(async(_,res)=>{const [rows]=await pool.query('SELECT id,name FROM franchises ORDER BY name');res.json(rows)}));
app.post('/api/owner/shops', authenticate, requireMenuAccess('owner'), asyncRoute(async(req,res)=>{
  const shop=ownerShopInput(req.body);
  if(shop.franchiseId){const [[brand]]=await pool.query('SELECT id FROM franchises WHERE id=?',[shop.franchiseId]);if(!brand)return res.status(400).json({error:'Choose a listed franchise brand.'})}
  const [result]=await pool.query(`INSERT INTO shops(name,address,area,city,latitude,longitude,franchise_id,is_franchise,phone,description,listing_source_url,directions_url,is_demo,owner_user_id,owner_theme_key,approval_status)
    VALUES(?,?,?,'Navsari',?,?,?,?,?,?,NULL,?,FALSE,?,?,'pending')`,[shop.name,shop.address,shop.area,shop.latitude,shop.longitude,shop.franchiseId,shop.isFranchise,shop.phone||null,shop.description||null,shopDirections(shop),req.user.id,shop.theme]);
  res.status(201).json({id:result.insertId,message:'Your shop is saved and waiting for admin approval.'});
}));
app.patch('/api/owner/shops/:id', authenticate, requireMenuAccess('owner'), asyncRoute(async(req,res)=>{
  const shop=ownerShopInput(req.body);
  const [[owned]]=await pool.query("SELECT id FROM shops WHERE id=? AND owner_user_id=? AND city='Navsari' AND is_demo=0",[req.params.id,req.user.id]);
  if(!owned)return res.status(404).json({error:'That shop is not managed by your owner account.'});
  if(shop.franchiseId){const [[brand]]=await pool.query('SELECT id FROM franchises WHERE id=?',[shop.franchiseId]);if(!brand)return res.status(400).json({error:'Choose a listed franchise brand.'})}
  await pool.query(`UPDATE shops SET name=?,address=?,area=?,latitude=?,longitude=?,franchise_id=?,is_franchise=?,phone=?,description=?,directions_url=?,owner_theme_key=?,approval_status='pending',approval_note=NULL,reviewed_by=NULL,reviewed_at=NULL WHERE id=? AND owner_user_id=?`,[shop.name,shop.address,shop.area,shop.latitude,shop.longitude,shop.franchiseId,shop.isFranchise,shop.phone||null,shop.description||null,shopDirections(shop),shop.theme,owned.id,req.user.id]);
  res.json({id:owned.id,message:'Shop changes are saved and waiting for admin approval.'});
}));
app.get('/api/owner/shops/:id/reviews', authenticate, requireMenuAccess('owner'), asyncRoute(async(req,res)=>{
  const [[owned]]=await pool.query('SELECT id FROM shops WHERE id=? AND owner_user_id=?',[req.params.id,req.user.id]);
  if(!owned)return res.status(404).json({error:'That shop is not managed by your owner account.'});
  const [rows]=await pool.query(`SELECT r.id,r.rating,r.body,r.created_at,COALESCE(u.display_name,'Tea lover') author_name,
    rr.body owner_reply,rr.updated_at reply_updated_at FROM reviews r LEFT JOIN users u ON u.id=r.user_id
    LEFT JOIN review_replies rr ON rr.review_id=r.id WHERE r.shop_id=? ORDER BY r.created_at DESC`,[owned.id]);res.json(rows);
}));
app.post('/api/owner/reviews/:id/reply', authenticate, requireMenuAccess('owner'), asyncRoute(async(req,res)=>{
  const body=String(req.body.body||'').trim().slice(0,2000);if(body.length<2)return res.status(400).json({error:'Write a reply before saving.'});
  const [[review]]=await pool.query('SELECT r.id,r.user_id,r.shop_id,s.name shop_name FROM reviews r JOIN shops s ON s.id=r.shop_id WHERE r.id=? AND s.owner_user_id=?',[req.params.id,req.user.id]);
  if(!review)return res.status(404).json({error:'That review is not for one of your shops.'});
  await pool.query(`INSERT INTO review_replies(review_id,owner_user_id,body) VALUES(?,?,?) ON CONFLICT (review_id) DO UPDATE SET owner_user_id=EXCLUDED.owner_user_id,body=EXCLUDED.body,updated_at=CURRENT_TIMESTAMP`,[review.id,req.user.id,body]);if(review.user_id)try{await createNotification({userId:review.user_id,actorUserId:req.user.id,type:'owner_reply',title:'The shop owner replied to your review',body:'New reply for your review of '+review.shop_name,href:'/shop/'+review.shop_id,relatedId:review.id})}catch(e){console.error('Could not create reply notification:',e.message)}res.json({message:'Your reply is now visible with the review.'});
}));
app.post('/api/owner/shops/:id/images', authenticate, requireMenuAccess('owner'), upload.single('image'), asyncRoute(async(req,res)=>{
  const [[shop]]=await pool.query("SELECT id FROM shops WHERE id=? AND owner_user_id=? AND city='Navsari' AND is_demo=0",[req.params.id,req.user.id]);
  if(!shop){if(req.file)fs.unlinkSync(req.file.path);return res.status(404).json({error:'That shop is not managed by your owner account.'})}
  if(!req.file)return res.status(400).json({error:'Choose a JPG, PNG, WEBP or GIF image under 5 MB.'});
  const imageUrl=`/uploads/${req.file.filename}`;await pool.query('INSERT INTO shop_images(shop_id,user_id,image_url,caption) VALUES(?,?,?,?)',[shop.id,req.user.id,imageUrl,String(req.body.caption||'').slice(0,240)]);res.status(201).json({image_url:imageUrl});
}));
app.get('/api/people', asyncRoute(async (req, res) => {
  const page=Math.max(1,Number.parseInt(req.query.page,10)||1),pageSize=Math.min(24,Math.max(1,Number.parseInt(req.query.pageSize,10)||12)),offset=(page-1)*pageSize;
  const [[count]]=await pool.query("SELECT COUNT(*) total FROM users WHERE home_city='Navsari' AND is_registered=1 AND discoverable=1 AND account_type IN ('user','owner','admin')");
  const [rows] = await pool.query("SELECT id,display_name,bio,avatar_url FROM users WHERE home_city='Navsari' AND is_registered=1 AND discoverable=1 AND account_type IN ('user','owner','admin') ORDER BY display_name,id LIMIT ? OFFSET ?",[pageSize,offset]);
  res.json({items:rows,total:Number(count.total),page,pageSize,totalPages:Math.ceil(Number(count.total)/pageSize)});
}));
app.post('/api/friend-requests', authenticate, requireMenuAccess('find-company'), asyncRoute(async(req,res)=>{const recipient=Number(req.body.recipient_id),body=String(req.body.body||'').trim().slice(0,500);if(!req.user.id||!recipient||recipient===req.user.id)return res.status(400).json({error:'Choose another registered member.'});const [[target]]=await pool.query("SELECT id FROM users WHERE id=? AND home_city='Navsari' AND is_registered=1 AND discoverable=1 AND account_type IN ('user','owner','admin')",[recipient]);if(!target)return res.status(404).json({error:'That registered profile is no longer available.'});const low=Math.min(recipient,req.user.id),high=Math.max(recipient,req.user.id);const [[friend]]=await pool.query('SELECT user_low FROM friends WHERE user_low=? AND user_high=?',[low,high]);if(friend)return res.status(409).json({error:'You are already friends.'});const [[pending]]=await pool.query("SELECT id FROM friend_requests WHERE status='pending' AND ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)) LIMIT 1",[req.user.id,recipient,recipient,req.user.id]);if(pending)return res.status(409).json({error:'A tea request is already pending between you.'});await pool.query('INSERT INTO friend_requests(sender_id,recipient_id,body) VALUES(?,?,?)',[req.user.id,recipient,body||'Would you like to meet for tea?']);res.status(201).json({message:'Tea request sent.'})}));
app.get('/api/notifications', authenticate, requireMenuAccess('notifications'), asyncRoute(async(req,res)=>{if(!req.user.id)return res.json([]);const [rows]=await pool.query("SELECT fr.id,fr.body,fr.status,fr.created_at,u.id sender_id,u.display_name sender_name FROM friend_requests fr JOIN users u ON u.id=fr.sender_id WHERE fr.recipient_id=? AND fr.status='pending' ORDER BY fr.created_at DESC",[req.user.id]);res.json(rows)}));
app.get('/api/notifications/inbox', authenticate, asyncRoute(async(req,res)=>{if(!req.user.id)return res.json([]);const [rows]=await pool.query('SELECT n.id,n.notification_type,n.title,n.body,n.href,n.related_id,n.is_read,n.created_at,n.actor_user_id,u.display_name actor_name FROM notifications n LEFT JOIN users u ON u.id=n.actor_user_id WHERE n.user_id=? ORDER BY n.created_at DESC LIMIT 100',[req.user.id]);res.json(rows)}));
app.post('/api/notifications/read-all', authenticate, asyncRoute(async(req,res)=>{if(req.user.id)await pool.query('UPDATE notifications SET is_read=TRUE WHERE user_id=? AND is_read=FALSE',[req.user.id]);res.json({ok:true})}));
app.post('/api/notifications/:id/read', authenticate, asyncRoute(async(req,res)=>{if(!req.user.id)return res.status(404).json({error:'Notification not found.'});const [result]=await pool.query('UPDATE notifications SET is_read=TRUE WHERE id=? AND user_id=?',[req.params.id,req.user.id]);if(!result.affectedRows)return res.status(404).json({error:'Notification not found.'});res.json({ok:true})}));
app.post('/api/friend-requests/:id/respond', authenticate, requireMenuAccess('notifications'), asyncRoute(async(req,res)=>{const action=req.body.action==='accept'?'accepted':req.body.action==='decline'?'declined':null;if(!action)return res.status(400).json({error:'Choose accept or decline.'});const conn=await pool.getConnection();try{await conn.beginTransaction();const [[request]]=await conn.query("SELECT id,sender_id,recipient_id FROM friend_requests WHERE id=? AND recipient_id=? AND status='pending' FOR UPDATE",[req.params.id,req.user.id]);if(!request){await conn.rollback();return res.status(404).json({error:'This request is no longer pending.'})}await conn.query('UPDATE friend_requests SET status=?,responded_at=NOW() WHERE id=?',[action,request.id]);if(action==='accepted')await conn.query('INSERT IGNORE INTO friends(user_low,user_high) VALUES(?,?)',[Math.min(request.sender_id,request.recipient_id),Math.max(request.sender_id,request.recipient_id)]);await conn.commit();res.json({status:action})}catch(e){await conn.rollback();throw e}finally{conn.release()}}));
app.delete('/api/friends/:id', authenticate, requireMenuAccess('find-company'), asyncRoute(async(req,res)=>{const friendId=Number(req.params.id);if(!Number.isInteger(friendId)||friendId<=0||friendId===req.user.id)return res.status(400).json({error:'Choose a valid friend to remove.'});const low=Math.min(friendId,req.user.id),high=Math.max(friendId,req.user.id);const [result]=await pool.query('DELETE FROM friends WHERE user_low=? AND user_high=?',[low,high]);if(!result.affectedRows)return res.status(404).json({error:'That person is not in your friends list.'});res.json({ok:true})}));
app.get('/api/me', authenticate, requireMenuAccess('me'), asyncRoute(async(req,res)=>{if(!req.user.id)return res.json({user:publicUser(req.user),friends:[],explored:[]});const [friends]=await pool.query("SELECT u.id,u.display_name,u.bio FROM friends f JOIN users u ON u.id=CASE WHEN f.user_low=? THEN f.user_high ELSE f.user_low END WHERE (f.user_low=? OR f.user_high=?) ORDER BY u.display_name",[req.user.id,req.user.id,req.user.id]);const [explored]=await pool.query("SELECT s.id,s.name,s.area,s.address,s.directions_url,e.first_explored,e.last_explored FROM explored_shops e JOIN shops s ON s.id=e.shop_id WHERE e.user_id=? AND s.city='Navsari' AND s.approval_status='approved' AND s.is_demo=0 ORDER BY e.last_explored DESC",[req.user.id]);res.json({user:publicUser(req.user),friends,explored})}));
app.post('/api/me/explored/:id', authenticate, asyncRoute(async(req,res)=>{const [[shop]]=await pool.query("SELECT id FROM shops WHERE id=? AND city='Navsari' AND approval_status='approved' AND is_demo=0",[req.params.id]);if(!shop)return res.status(404).json({error:'Shop not found in Navsari.'});await pool.query('INSERT INTO explored_shops(user_id,shop_id) VALUES(?,?) ON CONFLICT (user_id,shop_id) DO UPDATE SET last_explored=CURRENT_TIMESTAMP',[req.user.id,shop.id]);res.json({ok:true})}));
app.post('/api/messages/open/:friendId', authenticate, requireMenuAccess('messages'), asyncRoute(async(req,res)=>{
 const otherId=Number(req.params.friendId);if(!Number.isInteger(otherId)||otherId<=0||otherId===req.user.id)return res.status(400).json({error:'Choose a valid friend.'});
 const [[friend]]=await pool.query('SELECT user_low FROM friends WHERE user_low=LEAST(?,?) AND user_high=GREATEST(?,?)',[req.user.id,otherId,req.user.id,otherId]);if(!friend)return res.status(403).json({error:'You can only chat with people in your friends list.'});
 let [[conversation]]=await pool.query('SELECT c.id FROM conversations c JOIN conversation_members mine ON mine.conversation_id=c.id AND mine.user_id=? JOIN conversation_members theirs ON theirs.conversation_id=c.id AND theirs.user_id=? ORDER BY c.id DESC LIMIT 1',[req.user.id,otherId]);
 if(!conversation){const conn=await pool.getConnection();try{await conn.beginTransaction();const [created]=await conn.query('INSERT INTO conversations() VALUES()');const id=created.insertId;await conn.query('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?),(?,?)',[id,req.user.id,id,otherId]);await conn.commit();conversation={id}}catch(e){await conn.rollback();throw e}finally{conn.release()}}
 res.json({conversation_id:conversation.id,other_user_id:otherId});
}));
app.get('/api/messages', authenticate, requireMenuAccess('messages'), asyncRoute(async(req,res)=>{
 const [rows]=await pool.query('SELECT c.id conversation_id,u.id other_user_id,u.display_name,last.body last_message,last.created_at FROM conversation_members mine JOIN conversations c ON c.id=mine.conversation_id JOIN conversation_members theirs ON theirs.conversation_id=c.id AND theirs.user_id<>mine.user_id JOIN users u ON u.id=theirs.user_id JOIN friends f ON f.user_low=LEAST(mine.user_id,theirs.user_id) AND f.user_high=GREATEST(mine.user_id,theirs.user_id) LEFT JOIN messages last ON last.id=(SELECT MAX(m.id) FROM messages m WHERE m.conversation_id=c.id) WHERE mine.user_id=? ORDER BY COALESCE(last.created_at,c.created_at) DESC',[req.user.id]);res.json(rows);
}));
app.get('/api/messages/:id', authenticate, requireMenuAccess('messages'), asyncRoute(async(req,res)=>{
 const [[membership]]=await pool.query('SELECT conversation_id FROM conversation_members WHERE conversation_id=? AND user_id=?',[req.params.id,req.user.id]);if(!membership)return res.status(404).json({error:'Conversation not found.'});
 const [[other]]=await pool.query('SELECT user_id FROM conversation_members WHERE conversation_id=? AND user_id<>? LIMIT 1',[membership.conversation_id,req.user.id]);if(!other)return res.status(404).json({error:'Conversation not found.'});
 const [[friend]]=await pool.query('SELECT user_low FROM friends WHERE user_low=LEAST(?,?) AND user_high=GREATEST(?,?)',[req.user.id,other.user_id,req.user.id,other.user_id]);if(!friend)return res.status(403).json({error:'Messages are only available between friends.'});
 const [messages]=await pool.query('SELECT m.id,m.body,m.created_at,m.sender_id,u.display_name FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=? ORDER BY m.created_at',[membership.conversation_id]);res.json(messages);
}));
app.post('/api/messages', authenticate, requireMenuAccess('messages'), asyncRoute(async(req,res)=>{
 const recipientId=Number(req.body.recipient_id),requestedConversation=Number(req.body.conversation_id),body=String(req.body.body||'').trim().slice(0,2000);if(!body)return res.status(400).json({error:'Enter a message.'});let conversationId=requestedConversation,otherId=recipientId;
 if(conversationId){const [[membership]]=await pool.query('SELECT conversation_id FROM conversation_members WHERE conversation_id=? AND user_id=?',[conversationId,req.user.id]);if(!membership)return res.status(404).json({error:'Conversation not found.'});const [[other]]=await pool.query('SELECT user_id FROM conversation_members WHERE conversation_id=? AND user_id<>? LIMIT 1',[conversationId,req.user.id]);if(!other)return res.status(404).json({error:'Conversation not found.'});otherId=other.user_id}
 if(!Number.isInteger(otherId)||otherId<=0||otherId===req.user.id)return res.status(400).json({error:'Choose a valid friend.'});const [[friend]]=await pool.query('SELECT user_low FROM friends WHERE user_low=LEAST(?,?) AND user_high=GREATEST(?,?)',[req.user.id,otherId,req.user.id,otherId]);if(!friend)return res.status(403).json({error:'You can only message people in your friends list.'});
 const conn=await pool.getConnection();try{await conn.beginTransaction();if(!conversationId){const [[existing]]=await conn.query('SELECT c.id FROM conversations c JOIN conversation_members mine ON mine.conversation_id=c.id AND mine.user_id=? JOIN conversation_members theirs ON theirs.conversation_id=c.id AND theirs.user_id=? ORDER BY c.id DESC LIMIT 1',[req.user.id,otherId]);if(existing)conversationId=existing.id;else{const [created]=await conn.query('INSERT INTO conversations() VALUES()');conversationId=created.insertId;await conn.query('INSERT INTO conversation_members(conversation_id,user_id) VALUES(?,?),(?,?)',[conversationId,req.user.id,conversationId,otherId])}}const [sent]=await conn.query('INSERT INTO messages(conversation_id,sender_id,body) VALUES(?,?,?)',[conversationId,req.user.id,body]);await conn.commit();try{await createNotification({userId:otherId,actorUserId:req.user.id,type:'new_message',title:'New message from '+req.user.display_name,body:body.slice(0,180),href:'/messages?user='+req.user.id,relatedId:sent.insertId})}catch(e){console.error('Could not create message notification:',e.message)}res.status(201).json({conversation_id:conversationId,message:'Message sent.'})}catch(e){await conn.rollback();throw e}finally{conn.release()}
}));
app.post('/api/shops/:id/reviews', authenticate, requireMenuAccess('find-tea'), asyncRoute(async (req, res) => {
  const { rating } = req.body; const body = String(req.body.body || '').trim();
  if (!Number.isInteger(+rating) || rating < 1 || rating > 5 || !body) return res.status(400).json({ error: 'Write a review and choose a rating from 1 to 5.' });
  const [[shop]] = await pool.query("SELECT id,name,owner_user_id FROM shops WHERE id=? AND city='Navsari' AND approval_status='approved' AND is_demo=0", [req.params.id]);
  if (!shop) return res.status(404).json({ error: 'Shop not found in Navsari.' });
  const [result] = await pool.query('INSERT INTO reviews(shop_id,user_id,rating,body) VALUES(?,?,?,?)', [shop.id, req.user.id, +rating, body.slice(0, 1500)]);
  if(shop.owner_user_id)try{await createNotification({userId:shop.owner_user_id,actorUserId:req.user.id,type:'new_review',title:'A customer left a review',body:req.user.display_name+' reviewed '+shop.name,href:'/owner',relatedId:result.insertId})}catch(e){console.error('Could not create review notification:',e.message)}
  res.status(201).json({ id: result.insertId, message: 'Review added.' });
}));
app.post('/api/shops/:id/images', authenticate, requireMenuAccess('find-tea'), upload.single('image'), asyncRoute(async (req, res) => {
  const [[shop]] = await pool.query("SELECT id FROM shops WHERE id=? AND city='Navsari' AND approval_status='approved' AND is_demo=0", [req.params.id]);
  if (!shop) { if (req.file) fs.unlinkSync(req.file.path); return res.status(404).json({ error: 'Shop not found in Navsari.' }); }
  if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, WEBP or GIF image under 5 MB.' });
  const imageUrl = `/uploads/${req.file.filename}`;
  await pool.query('INSERT INTO shop_images(shop_id,user_id,image_url,caption) VALUES(?,?,?,?)', [shop.id, req.user.id, imageUrl, String(req.body.caption || '').slice(0, 240)]);
  res.status(201).json({ image_url: imageUrl });
}));

app.use(express.static(path.join(__dirname, '../dist')));
app.get('*', (req, res, next) => req.path.startsWith('/api') ? next() : res.sendFile(path.join(__dirname, '../dist/index.html')));
app.use((err, req, res, next) => {
  console.error(err);
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Images must be smaller than 5 MB.' : 'The image could not be uploaded.' });
  if (err.status) return res.status(err.status).json({error:err.message});
  if (err.code === '42P01' || err.code === '42703') return res.status(503).json({ error: 'The PostgreSQL schema is missing or out of date. Create it from server/schema.postgres.sql.' });
  res.status(500).json({ error: err.code === 'ECONNREFUSED' ? 'Cannot connect to PostgreSQL. Check the database service and connection settings.' : 'Something went wrong. Check the server console.' });
});
const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`Chai Circle API ready at http://localhost:${port}`));

