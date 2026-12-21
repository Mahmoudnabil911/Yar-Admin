import React,{useState,useEffect} from 'react';
import { User, Phone, Mail, ShieldCheck, KeyRound, BadgeCheck, Hash, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {usePrefs,useT} from '../i18n/prefs';
import {errorText} from '../i18n/errorText';
export {errorText};
export const useWords=useT;
import * as R from './repository';
import {isAuthenticated, authApi} from '../services/api/authApi';
export function useAccounts(){const[,set]=useState(0);useEffect(()=>R.subscribeAccounts(()=>set(v=>v+1)),[]);}
export function Field({label,...props}){return <label className="account-field"><span>{label}</span><input {...props}/></label>;}
export function PasswordField({label,...props}){const t=useT();const[show,setShow]=useState(false);return <div className="account-password"><Field label={label} type={show?'text':'password'} {...props}/><Button variant="ghost" size="icon" type="button" aria-label={show?t('إخفاء كلمة المرور','Hide Password'):t('إظهار كلمة المرور','Show Password')} title={show?t('إخفاء كلمة المرور','Hide Password'):t('إظهار كلمة المرور','Show Password')} onClick={()=>setShow(v=>!v)}>{show?<EyeOff/>:<Eye/>}</Button></div>;}
export function PasswordFields({current,setCurrent,password,setPassword,confirm,setConfirm}){const t=useT();const hasAuth=isAuthenticated();return <>{setCurrent&&<PasswordField label={<>{t('كلمة المرور الحالية','Current Password')}<span className="required-mark">*</span></>} autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)} required/>}<PasswordField label={<>{t('كلمة المرور الجديدة','New Password')}<span className="required-mark">*</span></>} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required/><PasswordField label={<>{t('تأكيد كلمة المرور','Confirm Password')}<span className="required-mark">*</span></>} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/><small>{hasAuth?t('12 إلى 128 حرفًا، تشمل حروفًا وأرقامًا.','12 to 128 characters, including letters and numbers.'):t('10 أحرف على الأقل، تتضمن حرفًا ورقمًا.','At least 10 characters, including a letter and a number.')}</small></>;}
export function ChangePasswordPage({mandatory=false}){
 const t=useT(),{lang}=usePrefs();useAccounts();const hasAuth=isAuthenticated();const localUser=R.currentAccount();const[remoteUser,setRemoteUser]=useState(null);const[current,setCurrent]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{if(!hasAuth)return;authApi.getMe().then(me=>setRemoteUser(me)).catch(()=>{});},[hasAuth]);
 const u=hasAuth?(remoteUser?{name:remoteUser.name,phoneE164:remoteUser.phone||'',email:remoteUser.email||''}:localUser):localUser;
 if(!u)return null;
 async function submit(e){
  e.preventDefault();setBusy(true);setMsg('');
  try{
   if(hasAuth){
    if(password!==confirm)throw new Error(t('كلمتا المرور غير متطابقتين.','Passwords must match.'));
    if(password.length<12||password.length>128||!/[a-zA-Z]/.test(password)||!/\d/.test(password)){
     throw new Error(t('كلمة المرور الجديدة يجب أن تكون 12 إلى 128 حرفاً وتشمل حروفاً وأرقاماً.','New password must be 12 to 128 characters with letters and digits.'));
    }
    const res=await authApi.changePassword(current,password);
    setCurrent('');setPassword('');setConfirm('');
    setMsg(res?.login_required?t('تم تغيير كلمة المرور بنجاح. تم إنهاء الجلسات السابقة، يرجى تسجيل الدخول مجدداً.','Password changed. Previous sessions revoked; please sign in again.'):t('تم تغيير كلمة المرور.','Password changed.'));
    return;
   }
   await R.changePassword(current,password,confirm);setCurrent('');setPassword('');setConfirm('');setMsg(t('تم تغيير كلمة المرور.','Password changed.'));
  }catch(e){setMsg(errorText(e,lang));}finally{setBusy(false);}
 }
 return (
  <section className="ops-page" data-no-translate>
   <div className="page-heading">
    <div>
     <div className="eyebrow">YAR / {t('الأمان','Security')}</div>
     <h1>{mandatory?t('تغيير كلمة المرور مطلوب','Password Change Required'):t('تغيير كلمة المرور','Change Password')}</h1>
     <p>{mandatory?t('غيّر كلمة المرور الحالية قبل الوصول إلى لوحة التحكم.','Change your current password before accessing the dashboard.'):t('حدّث كلمة مرور حسابك للحفاظ على أمان الجلسة.','Update your account password to keep your session secure.')}</p>
    </div>
   </div>

   <div className="panel" style={{padding:'24px 28px',maxWidth:580}}>
    <div style={{display:'flex',alignItems:'center',gap:12,paddingBottom:16,marginBottom:18,borderBottom:'1px solid var(--border)'}}>
     <span style={{width:40,height:40,borderRadius:10,display:'grid',placeItems:'center',background:'var(--c-eef4e7)',color:'var(--c-36542a)'}}>
      <KeyRound size={20} />
     </span>
     <div>
      <strong style={{display:'block',fontSize:14}}>{u.name}</strong>
      <small style={{color:'var(--muted)',fontSize:12}}><bdi>{u.phoneE164 || t('حساب الإدارة','Admin Account')}</bdi></small>
     </div>
    </div>
    <form className="account-form" style={{marginBlock:0,maxWidth:'100%'}} onSubmit={submit}>
     <PasswordFields {...{current,setCurrent,password,setPassword,confirm,setConfirm}}/>
     {msg&&<p role="status" style={{fontSize:13,padding:'10px 12px',borderRadius:8,background:'var(--c-f5f7f0)',border:'1px solid var(--border)'}}>{msg}</p>}
     <button disabled={busy} type="submit" className="button primary wide" style={{marginTop:4,justifyContent:'center'}}>{busy?t('جاري الحفظ...','Saving...'):t('تغيير كلمة المرور','Change Password')}</button>
    </form>
   </div>
  </section>
 );
}

export function Profile({mandatory=false, onOpenChangePassword}){
 const t=useT();useAccounts();const hasAuth=isAuthenticated();const localUser=R.currentAccount();const[remoteUser,setRemoteUser]=useState(null);
 useEffect(()=>{if(!hasAuth)return;authApi.getMe().then(me=>setRemoteUser(me)).catch(()=>{});},[hasAuth]);
 if(mandatory)return <ChangePasswordPage mandatory />;
 const u=hasAuth?(remoteUser?{id:remoteUser.id,name:remoteUser.name,phoneE164:remoteUser.phone||'',email:remoteUser.email||'',role:remoteUser.role,verified:remoteUser.verified}:localUser):localUser;
 if(!u)return null;
 const roleName=u.role==='admin'?t('مدير النظام','Administrator'):u.role==='booking_employee'?t('موظف الحجوزات','Booking Employee'):(u.role||'—');
 const initials=(u.name||'Y').trim().slice(0,2).toUpperCase();
 const infoCards=[
  {icon:User,label:t('الاسم الكامل','Full Name'),value:u.name||'—'},
  {icon:ShieldCheck,label:t('الدور والصلاحية','Role'),value:roleName},
  {icon:Phone,label:t('رقم الهاتف','Phone'),value:u.phoneE164||t('غير مسجّل','Not set'),ltr:Boolean(u.phoneE164)},
  {icon:Mail,label:t('البريد الإلكتروني','Email'),value:u.email||t('غير مسجّل','Not set'),ltr:Boolean(u.email)},
  {icon:BadgeCheck,label:t('حالة التحقق','Verification'),value:u.verified===undefined?'—':(u.verified?t('موثّق','Verified'):t('غير موثّق','Unverified'))},
  {icon:Hash,label:t('معرّف الحساب','Account ID'),value:`#${u.id||'—'}`,ltr:true},
 ];
 return (
  <section className="ops-page" data-no-translate>
   <div className="page-heading">
    <div>
     <div className="eyebrow">YAR / {t('الحساب','Account')}</div>
     <h1>{t('ملفي الشخصي','My Profile')}</h1>
     <p>{t('بيانات حسابك وصلاحياتك المسجلة على الخادم.','Your account details and permissions registered on the server.')}</p>
    </div>
    {onOpenChangePassword&&(
     <div className="heading-actions">
      <button type="button" className="button secondary" onClick={onOpenChangePassword}>
       <KeyRound size={16} />
       {t('تغيير كلمة المرور','Change Password')}
      </button>
     </div>
    )}
   </div>

   <div className="panel" style={{padding:'22px 26px',marginBottom:20,display:'flex',alignItems:'center',justifyContent:'space-between',gap:18,flexWrap:'wrap'}}>
    <div style={{display:'flex',alignItems:'center',gap:16}}>
     <span style={{width:56,height:56,borderRadius:14,display:'grid',placeItems:'center',background:'var(--green)',color:'var(--cream)',fontSize:20,fontWeight:600,flexShrink:0}}>
      {initials}
     </span>
     <div>
      <h2 style={{fontSize:20,fontWeight:600,margin:0}}>{u.name||'—'}</h2>
      <div style={{display:'flex',alignItems:'center',gap:8,marginTop:6,flexWrap:'wrap'}}>
       <span className="aud-status active">{roleName}</span>
       {u.verified!==undefined&&(
        <span className={`aud-status ${u.verified?'active':'suspended'}`}>
         {u.verified?t('موثّق','Verified'):t('غير موثّق','Unverified')}
        </span>
       )}
      </div>
     </div>
    </div>
    <span style={{fontSize:12,color:'var(--muted)'}}><bdi>ID #{u.id||'—'}</bdi></span>
   </div>

   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(260px, 1fr))',gap:16}}>
    {infoCards.map((item)=>{
     const IconComp=item.icon;
     return (
      <div className="panel" key={item.label} style={{padding:'18px 20px',display:'flex',alignItems:'center',gap:14}}>
       <span style={{width:40,height:40,borderRadius:10,display:'grid',placeItems:'center',background:'var(--c-f0f4e9)',color:'var(--c-36542a)',flexShrink:0}}>
        <IconComp size={18} />
       </span>
       <div style={{minWidth:0}}>
        <span style={{display:'block',fontSize:12,color:'var(--muted)',marginBottom:4}}>{item.label}</span>
        <strong style={{display:'block',fontSize:14,fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
         {item.ltr?<bdi dir="ltr">{item.value}</bdi>:item.value}
        </strong>
       </div>
      </div>
     );
    })}
   </div>
  </section>
 );
}
