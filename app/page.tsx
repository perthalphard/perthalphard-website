'use client';

import { useState, useEffect, useRef } from 'react';
import { useJsApiLoader, Autocomplete } from '@react-google-maps/api';
import { loadStripe } from '@stripe/stripe-js';
import { Elements } from '@stripe/react-stripe-js';
import CheckoutForm from './components/CheckoutForm';

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "");

const libraries: ("places")[] = ["places"];

const PRICING_RULES = {
  transfer: {
    sedan4:   { base: 55, limit: 20, perKmExtra: 1.00 }, 
    suv4:     { base: 65, limit: 20, perKmExtra: 1.20 }, 
    van6:     { base: 75, limit: 20, perKmExtra: 1.50 },
    alphard6: { base: 85, limit: 20, perKmExtra: 2.50 },
  },
  charter: {
    sedan4:   500,
    suv4:     600,
    van6:     650,
    alphard6: 800,
  },
  surcharges: { afterHours: 10, childSeat: 10 }
};

const PERTH_BOUNDS = {
  north: -31.4511,
  south: -32.5111,
  east: 116.3275,
  west: 115.5275,
};

// 🌍 全球主要国家/地区区号数据源 (支持中英双语搜索)
const ALL_COUNTRIES = [
  { code: "+61", name: "Australia (澳大利亚)" },
  { code: "+86", name: "China (中国大陆)" },
  { code: "+852", name: "Hong Kong (中国香港)" },
  { code: "+886", name: "Taiwan (中国台湾)" },
  { code: "+853", name: "Macau (中国澳门)" },
  { code: "+64", name: "New Zealand (新西兰)" },
  { code: "+1", name: "US / Canada (美国/加拿大)" },
  { code: "+44", name: "United Kingdom (英国)" },
  { code: "+65", name: "Singapore (新加坡)" },
  { code: "+60", name: "Malaysia (马来西亚)" },
  { code: "+81", name: "Japan (日本)" },
  { code: "+82", name: "South Korea (韩国)" },
  { code: "+62", name: "Indonesia (印尼)" },
  { code: "+63", name: "Philippines (菲律宾)" },
  { code: "+66", name: "Thailand (泰国)" },
  { code: "+84", name: "Vietnam (越南)" },
  { code: "+91", name: "India (印度)" },
  { code: "+971", name: "UAE (阿联酋)" },
  { code: "+33", name: "France (法国)" },
  { code: "+49", name: "Germany (德国)" },
  { code: "+39", name: "Italy (意大利)" },
  { code: "+34", name: "Spain (西班牙)" },
  { code: "+41", name: "Switzerland (瑞士)" },
  { code: "+31", name: "Netherlands (荷兰)" },
  { code: "+46", name: "Sweden (瑞典)" },
  { code: "+7", name: "Russia (俄罗斯)" },
  { code: "+55", name: "Brazil (巴西)" },
  { code: "+52", name: "Mexico (墨西哥)" },
  { code: "+27", name: "South Africa (南非)" },
];

export default function Home() {
  const [lang, setLang] = useState<'en' | 'zh'>('en');
  const [step, setStep] = useState(1); 
  const [bookingType, setBookingType] = useState<'transfer' | 'charter'>('transfer');
  const [isSending, setIsSending] = useState(false);
  const [clientSecret, setClientSecret] = useState("");

  // 📞 自定义电话下拉框状态
  const [isPhoneOpen, setIsPhoneOpen] = useState(false);
  const [phoneSearch, setPhoneSearch] = useState("");
  const phoneDropdownRef = useRef<HTMLDivElement>(null);

  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    libraries,
  });

  const [formData, setFormData] = useState({
    userName: '', userEmail: '', userPhone: '', countryCode: '+61', // 默认澳洲
    pickup: '', dropoff: '', dateTime: '', vehicleType: 'sedan4',
    checkedBags: '0', carryOns: '0', hasChildren: false,
    babySeats: '0', boosterSeats: '0', flightNumber: ''
  });

  const [distance, setDistance] = useState<number | null>(null);
  const [isAfterHours, setIsAfterHours] = useState(false);
  const [isFlightRequired, setIsFlightRequired] = useState(false);
  const [minDateTime, setMinDateTime] = useState<string>('');

  useEffect(() => {
    const now = new Date();
    now.setHours(now.getHours() + 2); 
    const tzOffset = now.getTimezoneOffset() * 60000; 
    const localISOTime = (new Date(now.getTime() - tzOffset)).toISOString().slice(0, 16);
    setMinDateTime(localISOTime);
  }, []);

  // 🖱️ 点击空白处关闭区号下拉框
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (phoneDropdownRef.current && !phoneDropdownRef.current.contains(event.target as Node)) {
        setIsPhoneOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const pickupAutocomplete = useRef<google.maps.places.Autocomplete | null>(null);
  const dropoffAutocomplete = useRef<google.maps.places.Autocomplete | null>(null);

  const calculateDistance = (origin: string, destination: string) => {
    if (!origin || !destination) return;
    const service = new google.maps.DistanceMatrixService();
    service.getDistanceMatrix({
      origins: [origin],
      destinations: [destination],
      travelMode: google.maps.TravelMode.DRIVING,
    }, (res, status) => {
      if (status === 'OK' && res && res.rows[0].elements[0].distance) {
        setDistance(res.rows[0].elements[0].distance.value / 1000);
      }
    });
  };

  const handlePlaceSelect = (type: 'pickup' | 'dropoff') => {
    const autocomplete = type === 'pickup' ? pickupAutocomplete.current : dropoffAutocomplete.current;
    if (autocomplete) {
      const place = autocomplete.getPlace();
      const address = place.formatted_address || place.name || "";
      if (address) {
        setFormData(prev => {
          const updated = { ...prev, [type]: address };
          if (bookingType === 'transfer' && updated.pickup && updated.dropoff) {
            calculateDistance(updated.pickup, updated.dropoff);
          }
          return updated;
        });
      }
    }
  };

  useEffect(() => {
    if (!formData.dateTime) return;
    const h = new Date(formData.dateTime).getHours();
    setIsAfterHours(h < 7 || h >= 22);
  }, [formData.dateTime]);

  useEffect(() => {
    const keys = ['airport', '机场', 'per', 't1', 't2', 't3', 't4', 'jandakot'];
    const check = (a: string) => keys.some(k => a.toLowerCase().includes(k));
    setIsFlightRequired(check(formData.pickup) || (bookingType === 'transfer' && check(formData.dropoff)));
  }, [formData.pickup, formData.dropoff, bookingType]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (name === 'userPhone') {
      setFormData(prev => ({ ...prev, [name]: value.replace(/[^0-9]/g, '') }));
      return;
    }
    if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: (e.target as HTMLInputElement).checked }));
      return;
    }
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const finalPrice = (() => {
    let total = 0;
    const vType = formData.vehicleType as keyof typeof PRICING_RULES.transfer;
    const rules = PRICING_RULES.transfer[vType];
    if (bookingType === 'transfer') {
      total += rules.base;
      if (distance && distance > rules.limit) total += (distance - rules.limit) * rules.perKmExtra;
    } else {
      total += PRICING_RULES.charter[vType];
    }
    total += (parseInt(formData.babySeats) + parseInt(formData.boosterSeats)) * PRICING_RULES.surcharges.childSeat;
    if (isAfterHours) total += PRICING_RULES.surcharges.afterHours;
    return Math.round(total);
  })();

  const handleProceedToPayment = async () => {
    if (!formData.userName || !formData.userPhone || !formData.userEmail) {
      alert(lang === 'en' ? "Please complete contact info" : "请填写完整的乘车人联系信息");
      return;
    }
    setIsSending(true);
    try {
      const res = await fetch('/api/create-payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: finalPrice }),
      });
      const data = await res.json();
      
      if (data.clientSecret) {
        setClientSecret(data.clientSecret);
        setStep(3); 
      } else {
        alert("Payment System Error.");
      }
    } catch (err) { alert("Network Error."); }
    finally { setIsSending(false); }
  };

  const handlePaymentSuccess = async () => {
    try {
      const res = await fetch('/api/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, bookingType, finalPrice, distance }),
      });
      if (res.ok) {
        setStep(4); 
      } else {
        alert("Payment succeeded, but system failed to send email. Please contact us.");
      }
    } catch (err) { console.error(err); }
  };

  if (!isLoaded) return <div className="h-screen flex items-center justify-center font-black text-slate-800">LOADING...</div>;

  return (
    <main className="min-h-screen bg-[#F1F5F9] flex flex-col items-center pt-8 pb-20 p-4 font-sans text-slate-900">
      
      <button onClick={() => setLang(lang === 'en' ? 'zh' : 'en')} className="self-end bg-white px-6 py-2.5 rounded-full shadow-lg text-sm font-black mb-8 border border-slate-200 uppercase active:scale-95 transition-all">
        {lang === 'en' ? '中文' : 'English'}
      </button>

      <div className="text-center mb-12">
        <h1 className="text-5xl md:text-6xl font-black mb-4 tracking-tighter text-slate-900 uppercase italic">PERTH ALPHARD</h1>
        <p className="text-slate-500 font-bold uppercase tracking-[0.4em] text-xs">
          {lang === 'en' ? 'Premium Chauffeur Service' : '珀斯高端定制接送'}
        </p>
        
        <div className="flex justify-center gap-3 mt-8">
          {[1, 2, 3, 4].map(s => (
            <div key={s} className={`h-2 rounded-full transition-all duration-500 ${step >= s ? 'w-10 md:w-16 bg-sky-500 shadow-[0_0_15px_rgba(14,165,233,0.5)]' : 'w-10 md:w-16 bg-slate-300'}`}></div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[3rem] shadow-[0_35px_60px_-15px_rgba(0,0,0,0.1)] w-full max-w-2xl overflow-hidden border border-slate-100">
        
        {step === 1 && (
          <div className="animate-in fade-in slide-in-from-right-8 duration-700">
            <div className="flex bg-slate-100 p-2 m-6 rounded-[2rem]">
              <button onClick={() => setBookingType('transfer')} className={`flex-1 py-4 text-base font-black rounded-[1.5rem] transition-all ${bookingType === 'transfer' ? 'bg-white shadow-xl text-sky-600' : 'text-slate-400'}`}>Transfer</button>
              <button onClick={() => setBookingType('charter')} className={`flex-1 py-4 text-base font-black rounded-[1.5rem] transition-all ${bookingType === 'charter' ? 'bg-white shadow-xl text-sky-600' : 'text-slate-400'}`}>{lang === 'en' ? 'Charter Tour' : '包车旅游'}</button>
            </div>

            <div className="p-8 md:p-12 space-y-8">
              <div className="space-y-4">
                <Autocomplete onLoad={ref => pickupAutocomplete.current = ref} onPlaceChanged={() => handlePlaceSelect('pickup')} options={{ componentRestrictions: { country: "au" }, bounds: PERTH_BOUNDS }}>
                  <input name="pickup" type="text" value={formData.pickup} onChange={handleChange} placeholder={lang === 'en' ? "Pickup Address" : "上车地点"} className="w-full bg-slate-50 p-6 rounded-[1.5rem] outline-none border-2 border-transparent focus:border-sky-500 focus:bg-white transition-all text-lg font-medium" />
                </Autocomplete>
                {bookingType === 'transfer' && (
                  <Autocomplete onLoad={ref => dropoffAutocomplete.current = ref} onPlaceChanged={() => handlePlaceSelect('dropoff')} options={{ componentRestrictions: { country: "au" }, bounds: PERTH_BOUNDS }}>
                    <input name="dropoff" type="text" value={formData.dropoff} onChange={handleChange} placeholder={lang === 'en' ? "Drop-off Location" : "下车地点"} className="w-full bg-slate-50 p-6 rounded-[1.5rem] outline-none border-2 border-transparent focus:border-sky-500 focus:bg-white transition-all text-lg font-medium" />
                  </Autocomplete>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <input name="dateTime" type="datetime-local" value={formData.dateTime} onChange={handleChange} min={minDateTime} lang={lang === 'en' ? 'en-AU' : 'zh-CN'} className="w-full bg-slate-50 p-5 rounded-2xl outline-none border border-slate-100 text-base font-bold appearance-none relative" />
                <select name="vehicleType" value={formData.vehicleType} onChange={handleChange} className="w-full bg-slate-50 p-5 rounded-2xl outline-none border border-slate-100 text-base font-bold cursor-pointer">
                  <option value="sedan4">Sedan (1-4人)</option>
                  <option value="suv4">SUV (1-4人)</option>
                  <option value="van6">MPV Van (5-6人)</option>
                  <option value="alphard6">Premium Alphard (5-6人)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <div className="flex-1 text-[10px] font-black text-slate-400 uppercase tracking-widest">Checked Luggage<select name="checkedBags" value={formData.checkedBags} onChange={handleChange} className="w-full bg-transparent font-black text-slate-800 text-xl mt-1 outline-none">{[0,1,2,3,4,5,6].map(n => <option key={n}>{n}</option>)}</select></div>
                  <div className="flex-1 text-[10px] font-black text-slate-400 uppercase tracking-widest">Carry-on<select name="carryOns" value={formData.carryOns} onChange={handleChange} className="w-full bg-transparent font-black text-slate-800 text-xl mt-1 outline-none">{[0,1,2,3,4].map(n => <option key={n}>{n}</option>)}</select></div>
                </div>
                <input 
                  name="flightNumber" 
                  type="text" 
                  value={formData.flightNumber} 
                  onChange={handleChange} 
                  placeholder={isFlightRequired 
                    ? (lang === 'en' ? "Flight Number (Required) *" : "航班号 (接送机必填) *") 
                    : (lang === 'en' ? "Flight / Charter # (Optional)" : "航班号 / 包机号 (选填)")} 
                  className={`w-full bg-slate-50 p-6 rounded-2xl outline-none uppercase font-bold border-2 transition-all ${isFlightRequired ? 'border-amber-400 bg-amber-50/50 placeholder:text-amber-600/70' : 'border-slate-100'}`} 
                />
              </div>

              <div className="p-6 bg-amber-50/80 rounded-[2rem] border border-amber-200 shadow-sm">
                <label className="flex items-center font-black text-slate-900 cursor-pointer text-base">
                  <input type="checkbox" name="hasChildren" checked={formData.hasChildren} onChange={handleChange} className="w-6 h-6 mr-4 accent-slate-900" />
                  {lang === 'en' ? "Add Child Seats? (+$10/seat)" : "需要儿童座椅? (每张+$10)"}
                </label>
                {formData.hasChildren && (
                  <div className="mt-6 pt-6 border-t border-amber-300 grid grid-cols-2 gap-8">
                    <div><span className="text-xs font-black text-amber-700 uppercase mb-2 block">Baby (0-4)</span><select name="babySeats" value={formData.babySeats} onChange={handleChange} className="w-full p-4 rounded-xl bg-white border-2 border-amber-200 font-bold outline-none">{[0,1,2].map(n => <option key={n}>{n}</option>)}</select></div>
                    <div><span className="text-xs font-black text-amber-700 uppercase mb-2 block">Booster (4-7)</span><select name="boosterSeats" value={formData.boosterSeats} onChange={handleChange} className="w-full p-4 rounded-xl bg-white border-2 border-amber-200 font-bold outline-none">{[0,1,2].map(n => <option key={n}>{n}</option>)}</select></div>
                  </div>
                )}
              </div>

              <button 
                onClick={() => { 
                  if (!formData.pickup || !formData.dateTime) {
                    alert(lang === 'en' ? "Please fill pickup and time" : "请填写上车地点与预约时间");
                    return;
                  }
                  if (isFlightRequired && !formData.flightNumber.trim()) {
                    alert(lang === 'en' ? "Please enter your flight number so our driver can track your status." : "涉及机场接送，请务必填写您的航班号，以便司机实时关注航班动态。");
                    return;
                  }
                  setStep(2); 
                }} 
                className="w-full bg-sky-500 text-white font-black py-7 rounded-[2.5rem] shadow-xl text-2xl hover:bg-sky-600 transition-all uppercase"
              >
                {lang === 'en' ? 'Next Step' : '下一步'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="p-10 md:p-16 space-y-10 animate-in fade-in slide-in-from-right-8 duration-700">
            <h3 className="text-3xl font-black text-slate-900">{lang === 'en' ? 'Passenger Details' : '乘车人联系信息'}</h3>
            <div className="space-y-8">
              <input name="userName" type="text" value={formData.userName} onChange={handleChange} placeholder={lang === 'en' ? "Full Name" : "姓名"} className="w-full bg-slate-50 p-6 rounded-2xl outline-none border-2 border-transparent focus:border-sky-500 focus:bg-white text-lg font-bold" />
              
              {/* 🌟 全新重写的：智能国家区号搜索与手机号输入 🌟 */}
              <div className="flex gap-4 relative" ref={phoneDropdownRef}>
                
                {/* 触发下拉的按钮 */}
                <div 
                  onClick={() => setIsPhoneOpen(!isPhoneOpen)}
                  className="w-36 bg-slate-50 p-6 rounded-2xl outline-none border-2 border-transparent hover:border-sky-200 focus:bg-white text-base font-bold cursor-pointer flex justify-between items-center transition-all"
                >
                  <span className="text-slate-700">{formData.countryCode}</span>
                  <span className="text-slate-400 text-xs">▼</span>
                </div>

                {/* 隐藏的智能下拉搜索面板 */}
                {isPhoneOpen && (
                  <div className="absolute top-[105%] left-0 w-72 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                    <div className="p-3 bg-slate-50 border-b border-slate-100">
                      <input
                        type="text"
                        autoFocus
                        placeholder={lang === 'en' ? "Search country or code..." : "搜索国家或区号 (如: China 或 86)"}
                        value={phoneSearch}
                        onChange={(e) => setPhoneSearch(e.target.value)}
                        className="w-full p-3 bg-white rounded-xl outline-none border border-slate-200 text-sm font-bold placeholder:font-normal focus:border-sky-400 transition-all"
                      />
                    </div>
                    <div className="max-h-60 overflow-y-auto">
                      {ALL_COUNTRIES.filter(c => c.name.toLowerCase().includes(phoneSearch.toLowerCase()) || c.code.includes(phoneSearch)).map((c, idx) => (
                        <div
                          key={idx}
                          onClick={() => {
                            setFormData(prev => ({ ...prev, countryCode: c.code }));
                            setIsPhoneOpen(false);
                            setPhoneSearch("");
                          }}
                          className="px-5 py-4 hover:bg-sky-50 cursor-pointer flex justify-between items-center transition-colors border-b border-slate-50 last:border-0"
                        >
                          <span className="text-slate-700 text-sm font-bold">{c.name}</span>
                          <span className="text-sky-600 text-sm font-black bg-sky-100/50 px-2 py-1 rounded-md">{c.code}</span>
                        </div>
                      ))}
                      {ALL_COUNTRIES.filter(c => c.name.toLowerCase().includes(phoneSearch.toLowerCase()) || c.code.includes(phoneSearch)).length === 0 && (
                        <div className="p-6 text-center text-slate-400 text-sm font-bold">
                          {lang === 'en' ? "No matches found" : "未找到匹配项"}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 手机号输入框 */}
                <input name="userPhone" type="tel" value={formData.userPhone} onChange={handleChange} placeholder={lang === 'en' ? "Mobile Number" : "联系电话"} className="flex-1 bg-slate-50 p-6 rounded-2xl outline-none border-2 border-transparent focus:border-sky-500 focus:bg-white text-lg font-bold" />
              </div>

              <input name="userEmail" type="email" value={formData.userEmail} onChange={handleChange} placeholder={lang === 'en' ? "Email Address" : "电子邮箱"} className="w-full bg-slate-50 p-6 rounded-2xl outline-none border-2 border-transparent focus:border-sky-500 focus:bg-white text-lg font-bold" />
            </div>
            <div className="flex gap-6">
              <button onClick={() => setStep(1)} className="flex-1 bg-slate-100 text-slate-500 font-black py-7 rounded-[2.5rem] text-xl hover:bg-slate-200 transition-all">Back</button>
              <button disabled={isSending} onClick={handleProceedToPayment} className={`flex-[2] text-white font-black py-7 rounded-[2.5rem] shadow-xl text-2xl transition-all ${isSending ? 'bg-slate-300' : 'bg-sky-500 hover:bg-sky-600'}`}>
                {isSending ? '...' : (lang === 'en' ? 'Go to Payment' : '前往付款')}
              </button>
            </div>
          </div>
        )}

        {step === 3 && clientSecret && (
          <div className="p-10 md:p-16 animate-in fade-in slide-in-from-right-8 duration-700">
            <h3 className="text-3xl font-black text-slate-900 mb-2">{lang === 'en' ? 'Secure Payment' : '安全支付'}</h3>
            <p className="text-slate-500 font-bold mb-6">
              {lang === 'en' ? 'Powered by Stripe. Your details are safe.' : '由 Stripe 提供安全加密，请放心支付。'}
            </p>
            
            <Elements stripe={stripePromise} options={{ clientSecret }}>
              <CheckoutForm amount={finalPrice} onSuccess={handlePaymentSuccess} lang={lang} />
            </Elements>

            <button onClick={() => setStep(2)} className="w-full bg-transparent text-slate-400 font-black py-4 rounded-[1.5rem] text-sm hover:text-slate-600 transition-all mt-6 uppercase tracking-widest">
              {lang === 'en' ? 'Wait, go back' : '返回上一步修改'}
            </button>
          </div>
        )}

        {step === 4 && (
          <div className="p-10 md:p-16 text-center space-y-8 animate-in zoom-in duration-700">
            <div className="w-24 h-24 bg-sky-100 text-sky-500 rounded-full flex items-center justify-center mx-auto text-5xl shadow-[0_0_30px_rgba(14,165,233,0.3)]">
              ✓
            </div>
            <h3 className="text-3xl font-black text-slate-900">{lang === 'en' ? 'Booking Confirmed!' : '预订成功！'}</h3>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
              <p className="text-slate-600 font-bold mb-2">
                {lang === 'en' 
                  ? `Thank you, ${formData.userName}! Your payment of $${finalPrice} AUD was successful.` 
                  : `感谢您，${formData.userName}！您已成功支付 $${finalPrice} AUD。`}
              </p>
              <p className="text-slate-500 text-sm">
                {lang === 'en' 
                  ? 'A confirmation email has been sent to your inbox.' 
                  : '一封包含行程详情的确认邮件已发送至您的邮箱。'}
              </p>
            </div>
            <button onClick={() => window.location.reload()} className="w-full bg-slate-900 text-white font-black py-6 rounded-[2rem] shadow-xl text-xl hover:bg-slate-800 transition-all uppercase">
              {lang === 'en' ? 'Book Another Ride' : '完成并再订一单'}
            </button>
          </div>
        )}

        {step < 3 && (
          <div className="p-10 bg-slate-900 text-white flex justify-between items-center border-t border-slate-800">
            <div className="space-y-2">
              <span className="text-slate-500 text-xs font-black uppercase">{lang === 'en' ? 'Estimated Total' : '预估总费用'}</span>
              <div className="flex items-baseline gap-2">
                <span className="text-6xl font-black text-sky-400 tracking-tighter">${finalPrice}</span>
                <span className="text-lg font-bold text-slate-500">AUD</span>
              </div>
            </div>
            <div className="text-right">
              {distance && bookingType === 'transfer' && <p className="text-xs font-black text-slate-400 uppercase">{distance.toFixed(1)} KM</p>}
              {isAfterHours && <p className="text-[10px] text-amber-400 font-black italic">NIGHT FEE INCL.</p>}
            </div>
          </div>
        )}
      </div>
      <p className="mt-12 text-xs font-black text-slate-300 uppercase tracking-[0.6em]">perthalphard.com.au</p>
    </main>
  );
}