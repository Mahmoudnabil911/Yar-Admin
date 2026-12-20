import {useState} from 'react';
import {Link} from '@tanstack/react-router';
import {Button} from '@/components/ui/button';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {Phone,ArrowUpRight,Send} from 'lucide-react';
import hero from '@/assets/yar-aviation.jpg';
import {normalizePhone} from '@/yar/accounts/phone';
import PhoneField from '@/yar/accounts/PhoneField';
import {INQUIRY_CATEGORIES} from '@/yar/inbox/service';
import {inboxApi} from '@/yar/services/api/inboxApi';
// @ts-expect-error -- plain JS module from the YAR app
import {errorText} from '@/yar/i18n/errorText.js';
const API_COUNTRY_CODES=new Set(['+964','+20','+971','+966','+962','+90','+44','+1']);
const categories:Record<string,[string,string]>={general:['استفسار عام','General Inquiry'],bookings:['الحجوزات والطلبات','Bookings & Reservations'],flights:['الطيران','Flights'],hotels:['الفنادق والخدمات','Hotels & Services'],refund:['الإلغاء والاسترداد','Cancellation & Refund Inquiry'],technical:['مشكلة تقنية','Technical Support'],account:['الحسابات','Account Assistance'],other:['أخرى','Other']};
export default function ContactPage({t}:{t:(ar:string,en:string)=>string}){
 const [country,setCountry]=useState('+964'),[form,setForm]=useState({fullName:'',phone:'',email:'',category:'general',subject:'',message:'',bookingReference:''}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reference,setReference]=useState('');
 const update=(key:keyof typeof form,value:string)=>setForm(f=>({...f,[key]:value}));
 const lang=t('ar','en');
 async function submit(e:React.FormEvent){
  e.preventDefault();
  if(busy)return;
  setError('');
  let phoneE164:string;
  try{
   phoneE164=normalizePhone(form.phone,country);
  }catch(err:any){
   setError(errorText(err,lang,{ar:'أدخل رقم هاتف صحيحًا مع رمز الدولة.',en:'Enter a valid mobile number with its country code.'}));
   return;
  }
  const fullName=form.fullName.trim();
  const subject=form.subject.trim();
  const message=form.message.trim();
  if(fullName.length<2||fullName.length>150){
   setError(t('يجب أن يكون الاسم الكامل بين 2 و 150 حرفًا.','Full name must be between 2 and 150 characters.'));
   return;
  }
  if(subject.length<4||subject.length>160){
   setError(t('يجب أن يكون عنوان الرسالة بين 4 و 160 حرفًا.','Subject must be between 4 and 160 characters.'));
   return;
  }
  if(message.length<20||message.length>3000){
   setError(t('يجب أن تكون تفاصيل الرسالة بين 20 و 3000 حرف.','Message must be between 20 and 3000 characters.'));
   return;
  }
  setBusy(true);
  try{
   const result=await inboxApi.submitPublicContact({
    full_name:fullName,
    phone:phoneE164,
    ...(API_COUNTRY_CODES.has(country)?{phone_country_code:country}:{}),
    email:form.email.trim()||undefined,
    category:form.category||'general',
    subject,
    message,
    booking_reference:form.bookingReference.trim()||undefined,
   });
   setReference(result.reference||(result.id?`YAR-SUP-${String(result.id).padStart(6,'0')}`:'—'));
  }catch(err:any){
   setError(errorText(err,lang,{ar:'تعذر إرسال طلبك حالياً. يرجى المحاولة مرة أخرى أو الاتصال بنا مباشرة.',en:'Unable to submit your request right now. Please try again or call us directly.'}));
  }finally{
   setBusy(false);
  }
 }
 return <main className="contact-page"><section className="contact-intro"><div className="contact-photo"><img src={hero} alt={t('طائرة فوق السحب','Aircraft above the clouds')}/><span>YAR / CONTACT</span></div><div className="public-eyebrow">{t('تواصل معنا','Contact Us')}</div><h1>{t('نسعد بتواصلك معنا، ونحن هنا لمساعدتك.',"We're Here to Help You.")}</h1><p>{t('هل لديك استفسار عن خدمات YAR أو حجز معين، أو تحتاج إلى مساعدة في استخدام النظام؟ أرسل لنا رسالتك مع بيانات التواصل، وسيتولى الفريق المختص مراجعة طلبك.','Have a question about YAR services, a reservation, or your experience using the platform? Send us your inquiry and contact details so our team can review your request.')}</p><h2>{t('اتصل بنا مباشرة','Call Us Directly')}</h2><a className="public-phone" href="tel:+9647831400500"><Phone/><bdi>+964 783 140 0500</bdi></a><div className="public-cta"><Button asChild><a href="tel:+9647831400500"><Phone/>{t('اتصل الآن','Call Now')}</a></Button><Button variant="outline" asChild><Link to="/support">{t('مركز المساعدة','Help Center')}<ArrowUpRight/></Link></Button></div><Link className="contact-privacy-link" to="/data-deletion">{t('طلبات الخصوصية وحذف البيانات','Privacy & Data Deletion Requests')}</Link></section><section className="contact-form-section"><span className="public-eyebrow">YAR / SUPPORT</span><h2>{t('أرسل استفسارك','Send Your Inquiry')}</h2><p>{t('يرجى تعبئة البيانات التالية حتى نتمكن من متابعة استفسارك.','Please complete the information below so our team can follow up on your request.')}</p>{reference?<div role="status"><h2>{t('تم استلام طلبك بنجاح','Your Inquiry Has Been Received')}</h2><p>{t('تم تسجيل استفسارك، احتفظ برقم الطلب للمتابعة.','Your inquiry has been registered. Keep your reference for follow-up.')}</p><strong>{reference}</strong></div>:<form onSubmit={submit} className="contact-form"><label>{t('الاسم الكامل','Full Name')}<input required minLength={2} maxLength={150} autoComplete="name" value={form.fullName} onChange={e=>update('fullName',e.target.value)}/></label><PhoneField label={t('رقم الهاتف','Mobile Number')} value={form.phone} onChange={(e:any)=>update('phone',e.target.value)} country={country} onCountryChange={(code:string)=>setCountry(code)} lang={lang} required/><label>{t('البريد الإلكتروني (اختياري)','Email Address (Optional)')}<input type="email" autoComplete="email" maxLength={150} value={form.email} onChange={e=>update('email',e.target.value)}/></label><label>{t('نوع الاستفسار','Inquiry Type')}<Select value={form.category} onValueChange={v=>update('category',v)}><SelectTrigger style={{minHeight:46,background:'var(--public-paper)',borderColor:'var(--public-line)',borderRadius:4}}><SelectValue/></SelectTrigger><SelectContent>{INQUIRY_CATEGORIES.map(c=><SelectItem value={c} key={c}>{t(...(categories[c] || categories['other'] || ['أخرى','Other']))}</SelectItem>)}</SelectContent></Select></label><label className="form-wide">{t('عنوان الرسالة','Subject')}<input required minLength={4} maxLength={160} value={form.subject} onChange={e=>update('subject',e.target.value)}/><small style={{color:'var(--muted-foreground)',fontSize:'11px'}}>{t('من 4 إلى 160 حرفاً','4 to 160 characters')}</small></label>{['bookings','flights','hotels','refund'].includes(form.category)&&<label className="form-wide">{t('رقم الحجز (اختياري)','Booking Reference (Optional)')}<input maxLength={80} value={form.bookingReference} onChange={e=>update('bookingReference',e.target.value)}/></label>}<label className="form-wide">{t('تفاصيل الرسالة','Message')}<textarea required minLength={20} maxLength={3000} rows={5} value={form.message} onChange={e=>update('message',e.target.value)}/><small style={{color:'var(--muted-foreground)',fontSize:'11px'}}>{t('من 20 إلى 3000 حرف','20 to 3000 characters')} ({form.message.trim().length}/3000)</small></label>{error&&<p className="form-wide" role="alert">{error}</p>}<Button className="form-wide" disabled={busy} type="submit"><Send/>{busy?t('جاري الإرسال…','Submitting…'):t('إرسال الطلب','Submit Inquiry')}</Button></form>}</section></main>;
}