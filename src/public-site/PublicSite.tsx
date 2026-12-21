import {useState,useEffect,lazy,Suspense} from 'react';
import {Link,ClientOnly} from '@tanstack/react-router';
import {Button} from '@/components/ui/button';
import {ArrowUpRight,Phone,Sun,Moon,Menu,X,Plane,Compass,Layers,Headphones,Search,LogIn} from 'lucide-react';
import hero from '@/assets/yar-aviation.jpg';
import content from './content.json';
// @ts-expect-error -- plain JS module from the YAR app
import {usePrefs,prefs,useT} from '@/yar/i18n/prefs.js';
import './public.css';
import YarLogo from '@/components/YarLogo';
import ContactPage from './ContactPage';
import AboutPage from './AboutPage';
import {appContentApi} from '@/yar/services/api/appContentApi';
const Login=lazy(()=>import('@/yar/auth/LoginScreen.jsx'));
const labels:Record<string,[string,string]>={ '/':['الرئيسية','Home'],'/about':['من نحن','About Us'],'/contact':['تواصل معنا','Contact Us'],'/support':['مركز المساعدة','Help Center'],'/login':['تسجيل الدخول','Sign In'],'/register':['تسجيل الدخول','Sign In'],'/privacy-policy':['سياسة الخصوصية','Privacy Policy'],'/terms':['الشروط والأحكام','Terms & Conditions'],'/refund-policy':['سياسة الإلغاء والاسترداد','Refund & Cancellation Policy'],'/cookie-policy':['سياسة ملفات تعريف الارتباط','Cookie Policy'],'/data-deletion':['طلب حذف الحساب والبيانات','Account & Data Deletion']};
const links=['/about','/contact','/support'] as const;
const policies=['/privacy-policy','/terms','/refund-policy','/cookie-policy','/data-deletion'] as const;
export function publicHead(page:string){const title=page==='home'?'YAR | Staff Sign In':page==='register'?'YAR | Staff Sign In':`YAR | ${labels['/'+page]?.[1]||page}`;const description=page==='home'||page==='login'?'Sign in to the YAR travel and tourism operations workspace using your Iraqi mobile number.':page==='register'?'Sign in to the YAR travel and tourism operations workspace. Registration is for app customers and does not grant dashboard access.':`${labels['/'+page]?.[1]||page} for YAR travel and tourism services, with Arabic and English information and support.`;return{meta:[{title},{name:'description',content:description},{property:'og:title',content:title},{property:'og:description',content:description},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]};}
export default function PublicSite({page='home'}:{page?:string}){
 const {lang,theme}=usePrefs();const t=useT();const changeLanguage=()=>prefs.set({lang:lang==='ar'?'en':'ar'});const changeTheme=()=>prefs.set({theme:theme==='dark'?'light':'dark'});const[menu,setMenu]=useState(false),[query,setQuery]=useState('');
 const [remoteFaq,setRemoteFaq]=useState<{q:string;a:string}[]|null>(null);
 const [faqLoading,setFaqLoading]=useState(false);
 useEffect(()=>{
  if(page!=='support')return;
  let active=true;
  setFaqLoading(true);
  appContentApi.getPublicContentSection('faqs',lang==='en'?'en':'ar')
   .then(res=>{
    if(!active)return;
    const mapped=(res.items||[])
     .slice()
     .sort((a,b)=>Number(a.order||0)-Number(b.order||0))
     .map(item=>({
      q:String(item.payload?.question||item.payload?.title||'').trim(),
      a:String(item.payload?.answer||item.payload?.body||'').trim(),
     }))
     .filter(item=>item.q&&item.a);
    setRemoteFaq(mapped);
   })
   .catch(()=>{if(active)setRemoteFaq([]);})
   .finally(()=>{if(active)setFaqLoading(false);});
  return()=>{active=false;};
 },[page,lang]);
 const data=content[page as keyof typeof content];const paragraphs=data?(lang==='ar'?data.ar:data.en):[];
 const staticFaq=page==='support'?paragraphs.slice(3).reduce<{q:string;a:string}[]>((a,v,i)=>{if(i%2===0)a.push({q:v,a:''});else {const last=a.at(-1);if(last)last.a=v;}return a;},[]):[];
 const faq=remoteFaq&&remoteFaq.length>0?remoteFaq:staticFaq;
 const isAuthPage = page==='home'||page==='login'||page==='register';
 return <div className="public-site" dir={lang==='ar'?'rtl':'ltr'} lang={lang}><header className="public-nav"><Link to="/" className="public-logo" aria-label="YAR"><YarLogo lang={lang}/></Link><span className="public-page-title">{page==='register'?t('تسجيل الدخول','Sign In'):page==='home'||page==='login'?t('تسجيل الدخول','Sign In'):t(...(labels['/'+page]||['YAR','YAR']))}</span><nav className={menu?'is-open':''} aria-label={t('القائمة الرئيسية','Main Navigation')}>{page!=='login'&&page!=='home'&&page!=='register'&&(<Link to="/login" className="public-nav-login" onClick={()=>setMenu(false)}><LogIn aria-hidden="true"/>{t('تسجيل الدخول','Sign In')}</Link>)}{links.map(path=><Link key={path} to={path} className={path.slice(1)===page?'active':''} onClick={()=>setMenu(false)}>{t(...(labels[path]||['YAR','YAR']))}</Link>)}</nav><div className="public-tools"><Button size="sm" variant="ghost" onClick={changeLanguage}>{lang==='ar'?'EN':'ع'}</Button><Button size="icon" variant="ghost" aria-label={t('تغيير المظهر','Change Theme')} onClick={changeTheme}>{theme==='dark'?<Sun/>:<Moon/>}</Button><Button size="icon" variant="ghost" className="public-menu" aria-label={t('القائمة','Menu')} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</Button></div></header>
 {isAuthPage?<section className="public-login"><img className="login-cover" src={hero} alt={t('طائرة فوق السحب','Aircraft above the clouds')} width={1920} height={1088}/><div className="login-visual"><div className="public-eyebrow">{t("YAR | إدارة السفر بآفاق أوسع","YAR | Smarter Travel Management")}</div><span>YAR</span><h2>{t("إدارة أكثر ذكاءً، وتجربة أكثر سلاسة.","Simplify Operations. Elevate Every Journey.")}</h2><p>{t("منصة YAR لإدارة عمليات السفر والسياحة، وتنظيم الحجوزات والطلبات ومتابعة الخدمات والموردين، من خلال واجهة موحدة تساعد فريق العمل على إنجاز مهامه بوضوح وكفاءة.","YAR is a travel and tourism management platform designed to organize bookings, requests, services, and supplier operations through a unified workspace that helps teams work with clarity and efficiency.")}</p></div><div className="login-frame"><ClientOnly fallback={<p>{t('جاري التحميل...','Loading…')}</p>}><Suspense fallback={<p>{t('جاري التحميل...','Loading…')}</p>}><Login initialMode={page==='register'?'register':'login'}/></Suspense></ClientOnly></div></section>:page==='contact'?<ContactPage t={t}/>:page==='about'?<AboutPage t={t} lang={lang}/>:<main className="public-document"><div className="document-heading"><span className="public-eyebrow">YAR / {t('المعلومات والدعم','Information & Support')}</span><h1>{t(...(labels['/'+page]||['YAR','YAR']))}</h1>{policies.some(p=>p.slice(1)===page)&&<p>{t('آخر تحديث: 10 نوفمبر 2026','Last Updated: November 10, 2026')}</p>}</div>{page==='support'?<><label className="faq-search"><Search/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('ابحث في الأسئلة','Search questions')}/></label><div className="public-faq">{faqLoading&&remoteFaq===null?<p role="status" style={{color:'var(--public-muted)'}}>{t('جاري تحميل الأسئلة...','Loading questions...')}</p>:faq.filter(f=>`${f.q} ${f.a}`.toLowerCase().includes(query.toLowerCase())).map((f,idx)=><details key={`${f.q}-${idx}`}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div></>:<div className="document-grid">{policies.some(p=>p.slice(1)===page)&&<aside className="document-toc"><strong>{t('في هذه الصفحة','On This Page')}</strong>{paragraphs.filter(s=>/^\d+\./.test(s)).map(s=><a href={'#section-'+paragraphs.indexOf(s)} key={s}>{s}</a>)}</aside>}<article className="document-copy">{paragraphs.map((s,i)=>{if(s.includes('+964'))return <a className="public-phone" href="tel:+9647831400500" key={i}><Phone/><bdi>+964 783 140 0500</bdi></a>;if(s.startsWith('Fields:')||s.startsWith('Inquiry Types:')||s.startsWith('Button:')||s.startsWith('Submit Button:'))return null;return /^\d+\./.test(s)||s.length<65?<h2 id={'section-'+i} key={i}>{s}</h2>:<p key={i}>{s}</p>;})}{page==='about'&&<a href="https://bracedev.com/" target="_blank" rel="noreferrer">BRACE Development <ArrowUpRight size={16}/></a>}{(page==='data-deletion')&&<section className="public-request"><h2>{t('طلب حذف الحساب والبيانات','Account & Data Deletion Request')}</h2><p>{t('لإرسال طلبك حاليًا، يرجى الاتصال بفريق YAR. استقبال الطلبات عبر الموقع غير متاح بعد.','To submit your request at this time, please call YAR. Web request delivery is not yet available.')}</p><form onSubmit={e=>e.preventDefault()}><label>{t('رقم الهاتف أو بيانات الاتصال المسجلة','Mobile Number or Registered Contact')}<input disabled/></label><label>{t('رقم الهاتف','Phone Number')}<input disabled type="tel"/></label>{page==='data-deletion'&&<label>{t('نوع الطلب','Request Type')}<select disabled><option>{t('حذف الحساب','Account Deletion')}</option><option>{t('حذف البيانات الشخصية','Personal Data Deletion')}</option></select></label>}<label>{t('تفاصيل الطلب','Request Details')}<textarea disabled/></label><Button disabled type="submit">{t('الإرسال عبر الموقع غير متاح','Web Submission Unavailable')}</Button></form><Button asChild><a href="tel:+9647831400500"><Phone/>{t('اتصل الآن','Call Now')}</a></Button></section>}</article></div>}{policies.some(p=>p.slice(1)===page)&&<nav className="related-policies">{policies.map(p=><Link key={p} to={p}>{t(...(labels[p]||['YAR','YAR']))}</Link>)}</nav>}</main>}
 <footer className="public-footer"><div><YarLogo lang={lang} className="footer-logo"/><p>{t('رحلات أكثر تنظيمًا. تجربة أكثر سلاسة.','Smarter travel. Smoother experiences.')}</p></div><div><h3>YAR</h3>{links.slice(0,3).map(p=><Link key={p} to={p}>{t(...(labels[p]||['YAR','YAR']))}</Link>)}</div><div><h3>{t('المعلومات','Information')}</h3>{policies.map(p=><Link key={p} to={p}>{t(...(labels[p]||['YAR','YAR']))}</Link>)}</div><div><h3>{t('الدعم والتطوير','Support & Development')}</h3><Link to="/support">{t('مركز المساعدة','Help Center')}</Link><a href="tel:+9647831400500"><bdi>+964 783 140 0500</bdi></a><a href="https://bracedev.com/" target="_blank" rel="noreferrer">BRACE Development <ArrowUpRight size={14}/></a></div><div className="public-copyright"><span>{t('© YAR. جميع الحقوق محفوظة.','© YAR. All rights reserved.')}</span><a href="https://bracedev.com/" target="_blank" rel="noreferrer">{t('تصميم وتطوير BRACE Development','Designed & Developed by BRACE Development')}</a></div></footer></div>;
}
