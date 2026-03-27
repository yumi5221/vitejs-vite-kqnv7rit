import React, { useState, useEffect, useMemo } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  Circle, 
  Calendar as CalendarIcon, 
  Clock, 
  Image as ImageIcon,
  X,
  AlertCircle,
  Hash,
  Edit2,
  CalendarDays
} from 'lucide-react';

// === Firebase 云端服务导入 ===
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';

// --- 初始化 Firebase (专属云端配置) ---
const firebaseConfig = {
  apiKey: "AIzaSyCXb1b0G3cIjpBsTJs3YTKV3yy-efmI_Pk",
  authDomain: "yumiko-planner.firebaseapp.com",
  projectId: "yumiko-planner",
  storageBucket: "yumiko-planner.firebasestorage.app",
  messagingSenderId: "992230795138",
  appId: "1:992230795138:web:7004fd4c62889b179c119b",
  measurementId: "G-ZE6Q0CRHGQ"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = 'yumiko-planner';

// --- 常量与配色 (张扬的 Apple 马卡龙色系) ---
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const APPLE_VIBRANT_COLORS = [
  { bg: 'bg-[#FF3B30]/15', text: 'text-[#FF3B30]', border: 'border-[#FF3B30]/30' }, // Apple Red
  { bg: 'bg-[#FF9500]/15', text: 'text-[#FF9500]', border: 'border-[#FF9500]/30' }, // Apple Orange
  { bg: 'bg-[#FFCC00]/20', text: 'text-[#D4AA00]', border: 'border-[#FFCC00]/40' }, // Apple Yellow
  { bg: 'bg-[#34C759]/15', text: 'text-[#34C759]', border: 'border-[#34C759]/30' }, // Apple Green
  { bg: 'bg-[#5AC8FA]/15', text: 'text-[#00A2FF]', border: 'border-[#5AC8FA]/30' }, // Apple Light Blue
  { bg: 'bg-[#007AFF]/15', text: 'text-[#007AFF]', border: 'border-[#007AFF]/30' }, // Apple Blue
  { bg: 'bg-[#5856D6]/15', text: 'text-[#5856D6]', border: 'border-[#5856D6]/30' }, // Apple Purple
  { bg: 'bg-[#FF2D55]/15', text: 'text-[#FF2D55]', border: 'border-[#FF2D55]/30' }, // Apple Pink
];

const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
const getFirstDayOfMonth = (year, month) => {
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1; 
};

// 倒计时逻辑
const getCountdownData = (deadline) => {
  if (!deadline) return { text: "NO ACTIVE DEADLINES", isUrgent: false };
  const now = new Date();
  const target = new Date(deadline);
  let diff = target - now;

  if (diff <= 0) return { text: "TIME IS UP", isUrgent: true };

  const d = Math.floor(diff / (1000 * 60 * 60 * 24));
  const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const m = Math.floor((diff / (1000 * 60)) % 60);
  const s = Math.floor((diff / 1000) % 60);

  const isUrgent = diff < 48 * 60 * 60 * 1000;
  return { text: `${d}D ${h}H ${m}M ${s}S`, isUrgent };
};

export default function App() {
  const [user, setUser] = useState(null); // 用户云端身份验证
  const [isDBReady, setIsDBReady] = useState(false); // 数据库加载状态

  const [currentDate, setCurrentDate] = useState(new Date(2026, 2, 1));
  const [selectedDate, setSelectedDate] = useState(new Date(2026, 2, 24));
  const [plans, setPlans] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDdlModalOpen, setIsDdlModalOpen] = useState(false);
  const [bearImage, setBearImage] = useState(null);
  const [timer, setTimer] = useState(new Date());
  const [rateView, setRateView] = useState('daily');

  const [formData, setFormData] = useState({
    id: null,
    name: '',
    ddl: '',
    note: ''
  });

  // === Firebase 身份认证 ===
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // === Firebase 数据同步 (监听 Plans 和 图片) ===
  useEffect(() => {
    if (!user) return;

    // 1. 监听 Plans 数据
    const plansRef = collection(db, 'artifacts', appId, 'users', user.uid, 'plans');
    const unsubscribePlans = onSnapshot(plansRef, (snapshot) => {
      const loadedPlans = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setPlans(loadedPlans);
      setIsDBReady(true);
    }, (error) => console.error("Plans Sync Error:", error));

    // 2. 监听小熊图片设置
    const settingsRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'profile');
    const unsubscribeSettings = onSnapshot(settingsRef, (docSnap) => {
      if (docSnap.exists() && docSnap.data().bearImage) {
        setBearImage(docSnap.data().bearImage);
      } else {
        setBearImage(null);
      }
    }, (error) => console.error("Settings Sync Error:", error));

    return () => {
      unsubscribePlans();
      unsubscribeSettings();
    };
  }, [user]);


  useEffect(() => {
    const interval = setInterval(() => setTimer(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  const selectedDateStr = selectedDate.toDateString();
  const dailyPlans = plans.filter(p => new Date(p.date).toDateString() === selectedDateStr);
  const dailyRate = dailyPlans.length > 0 ? Math.round((dailyPlans.filter(p => p.done).length / dailyPlans.length) * 100) : 0;

  const monthlyPlans = plans.filter(p => {
    const pDate = new Date(p.date);
    return pDate.getMonth() === month && pDate.getFullYear() === year;
  });
  const monthlyRate = monthlyPlans.length > 0 ? Math.round((monthlyPlans.filter(p => p.done).length / monthlyPlans.length) * 100) : 0;

  const displayRate = rateView === 'daily' ? dailyRate : monthlyRate;

  const activeDeadlines = useMemo(() => {
    return plans.filter(p => !p.done && p.ddl).sort((a, b) => new Date(a.ddl) - new Date(b.ddl));
  }, [plans]);

  const topDeadlines = activeDeadlines.slice(0, 2);
  const hasUrgentDdl = topDeadlines.length > 0 && getCountdownData(topDeadlines[0].ddl).isUrgent;

  // === 保存计划到云端 ===
  const handleSavePlan = async (e) => {
    if (e) e.preventDefault();
    if (!formData.name || !user) return;
    
    const planId = formData.id ? formData.id : Date.now().toString();
    const existingPlan = plans.find(p => p.id === formData.id);

    const planData = {
      name: formData.name,
      date: formData.id ? existingPlan.date : selectedDate.toISOString(),
      ddl: formData.ddl || null,
      note: formData.note,
      done: formData.id ? existingPlan.done : false,
      colorIndex: formData.id ? existingPlan.colorIndex : Math.floor(Math.random() * APPLE_VIBRANT_COLORS.length)
    };

    // 写入 Firebase
    await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'plans', planId), planData);
    resetForm();
  };

  const handleEdit = (plan) => {
    setFormData({ id: plan.id, name: plan.name, ddl: plan.ddl || '', note: plan.note || '' });
  };

  const resetForm = () => {
    setFormData({ id: null, name: '', ddl: '', note: '' });
  };

  // === 更新状态到云端 ===
  const toggleDone = async (id) => {
    if (!user) return;
    const plan = plans.find(p => p.id === id);
    if (plan) {
      await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'plans', id.toString()), { ...plan, done: !plan.done });
    }
  };

  // === 从云端删除 ===
  const deletePlan = async (id) => {
    if (!user) return;
    await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'plans', id.toString()));
    if (formData.id === id) resetForm();
  };

  // === 压缩并保存图片到云端 ===
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file && user) {
      const reader = new FileReader();
      reader.onload = (event) => {
        // 创建一个 Image 对象来进行压缩，防止 Firebase 超出 1MB 限制
        const img = new Image();
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 400; // 压缩尺寸
          const scaleSize = MAX_WIDTH / img.width;
          canvas.width = MAX_WIDTH;
          canvas.height = img.height * scaleSize;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          
          const compressedBase64 = canvas.toDataURL('image/jpeg', 0.8);
          // 写入 Firebase
          await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'profile'), { bearImage: compressedBase64 });
        };
        img.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  };

  // === 删除云端图片 ===
  const handleRemoveImage = async (e) => {
    if (e.detail === 3 && user) {
       await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'profile'), { bearImage: null });
    }
  };

  return (
    <>
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background-color: rgba(157, 148, 255, 0.4);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background-color: rgba(157, 148, 255, 0.8);
        }
        .tabular-countdown {
          font-variant-numeric: tabular-nums;
        }
      `}</style>

      {/* 如果正在连接云端，显示加载状态 */}
      {!isDBReady ? (
        <div className="min-h-screen bg-[#F2F2F7] flex items-center justify-center flex-col gap-4 text-[#9D94FF]">
          <CalendarIcon size={48} className="animate-pulse" />
          <p className="font-black tracking-widest text-sm uppercase">Connecting to Cloud Space...</p>
        </div>
      ) : (
      <div className="min-h-screen bg-[#F2F2F7] text-[#1C1C1E] p-4 md:p-8 font-sans selection:bg-[#9D94FF]/30">
        <div className="max-w-[1400px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* ================= LEFT: 日历主区域 ================= */}
          <div className="lg:col-span-8 bg-white rounded-[2.5rem] shadow-sm border border-black/5 overflow-hidden flex flex-col transition-all h-full min-h-[850px]">
            <div className="bg-[#9D94FF] p-8 flex items-center justify-between text-white relative">
              <div className="flex items-center gap-6">
                <button onClick={() => setCurrentDate(new Date(year, month - 1, 1))} className="p-2 hover:bg-white/20 rounded-full transition-all">
                  <ChevronLeft size={24} />
                </button>
                <h2 className="text-3xl font-bold tracking-tight">
                  {MONTHS[month]} {year}
                </h2>
                <button onClick={() => setCurrentDate(new Date(year, month + 1, 1))} className="p-2 hover:bg-white/20 rounded-full transition-all">
                  <ChevronRight size={24} />
                </button>
              </div>
              <button 
                onClick={() => { setCurrentDate(new Date()); setSelectedDate(new Date()); }}
                className="bg-white/20 backdrop-blur-md px-6 py-2 rounded-full text-sm font-semibold hover:bg-white/30 transition-all border border-white/20"
              >
                TODAY
              </button>
            </div>

            <div className="p-6 flex-1 flex flex-col">
              <div className="grid grid-cols-7 gap-1 mb-4">
                {DAYS.map((day, i) => (
                  <div key={day} className={`text-center text-[10px] font-black tracking-widest py-2 ${i >= 5 ? 'text-orange-400' : 'text-slate-400'}`}>
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 flex-1">
                {Array.from({ length: firstDay }).map((_, i) => (
                  <div key={`empty-${i}`} className="min-h-[100px] p-2 opacity-10 text-slate-400 text-sm font-medium">
                    {new Date(year, month, -firstDay + i + 1).getDate()}
                  </div>
                ))}
                
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const dateObj = new Date(year, month, day);
                  const isSelected = dateObj.toDateString() === selectedDate.toDateString();
                  const isToday = dateObj.toDateString() === new Date().toDateString();
                  const dayPlans = plans.filter(p => new Date(p.date).toDateString() === dateObj.toDateString());

                  return (
                    <button
                      key={day}
                      onClick={() => { 
                        setSelectedDate(dateObj); 
                        resetForm(); 
                        setIsModalOpen(true); 
                      }}
                      className={`min-h-[100px] p-2 rounded-2xl transition-all border-2 flex flex-col items-start gap-1 group relative
                        ${isSelected ? 'border-[#9D94FF] bg-[#9D94FF]/5 shadow-inner' : 'border-transparent hover:bg-slate-50'}
                      `}
                    >
                      <span className={`text-sm font-bold ${isToday ? 'text-[#9D94FF]' : 'text-slate-500'}`}>
                        {day}
                      </span>
                      
                      <div className="w-full flex flex-col gap-1 overflow-hidden">
                        {dayPlans.slice(0, 4).map((plan) => (
                          <div 
                            key={plan.id} 
                            className={`w-full h-4 rounded-md text-[9px] px-1.5 flex items-center font-bold truncate border-l-2
                              ${plan.done ? 'line-through opacity-80' : ''} 
                              ${APPLE_VIBRANT_COLORS[plan.colorIndex].bg} ${APPLE_VIBRANT_COLORS[plan.colorIndex].text} ${APPLE_VIBRANT_COLORS[plan.colorIndex].border}
                            `}
                          >
                            {plan.name}
                          </div>
                        ))}
                        {dayPlans.length > 4 && (
                          <div className="text-[9px] text-slate-400 pl-1 font-bold">+{dayPlans.length - 4}</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ================= RIGHT: 侧边栏区域 ================= */}
          <div className="lg:col-span-4 flex flex-col gap-5 h-full">
            
            {/* 工具 1: DDL 倒计时 */}
            <div 
              onClick={() => setIsDdlModalOpen(true)}
              className={`p-6 rounded-[2.5rem] shadow-sm border border-black/5 transition-all cursor-pointer hover:shadow-md
              ${hasUrgentDdl ? 'bg-[#FFF0F0] border-red-200' : 'bg-white'}
            `}>
              <div className="flex justify-between items-center mb-3">
                <div className={`flex items-center gap-1.5 font-black text-xs tracking-widest uppercase
                  ${hasUrgentDdl ? 'text-red-500' : 'text-[#9D94FF]'}
                `}>
                  {hasUrgentDdl ? <AlertCircle size={16} /> : <Clock size={16} />} 
                  {hasUrgentDdl ? 'Urgent Deadline' : 'Active Deadlines'}
                </div>
                {topDeadlines.length > 0 && (
                  <span className="text-[10px] font-bold text-slate-400 bg-black/5 px-2 py-1 rounded-full">VIEW ALL</span>
                )}
              </div>

              {topDeadlines.length > 0 ? (
                <div className="space-y-4">
                  {topDeadlines.map(ddl => {
                    const cd = getCountdownData(ddl.ddl);
                    return (
                      <div key={ddl.id} className="flex flex-col">
                        <div className="text-sm font-bold text-slate-700 truncate mb-0.5">{ddl.name}</div>
                        <div className={`text-2xl font-black tabular-countdown tracking-tight
                          ${cd.isUrgent ? 'text-red-500' : 'text-[#1D1D1F]'}
                        `}>
                          {cd.text}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-sm font-bold text-slate-400 py-2">Yumiko has no active deadlines.</div>
              )}
            </div>

            {/* 工具 2: Rate 进度条 */}
            <div className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-black/5">
              <div className="flex justify-between items-end mb-4">
                <div>
                  <div className="flex gap-2 mb-3 bg-[#F2F2F7] p-1 rounded-xl w-max">
                    <button 
                      onClick={() => setRateView('daily')} 
                      className={`text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-lg transition-all ${rateView === 'daily' ? 'bg-white text-[#9D94FF] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                      Daily
                    </button>
                    <button 
                      onClick={() => setRateView('monthly')} 
                      className={`text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-lg transition-all ${rateView === 'monthly' ? 'bg-white text-[#9D94FF] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                      Monthly
                    </button>
                  </div>
                  <div className="text-[#1D1D1F] text-xl font-black">Yumiko's Progress</div>
                </div>
                <div className="text-4xl font-black text-[#9D94FF] tabular-nums">{displayRate}%</div>
              </div>
              <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-[#9D94FF] transition-all duration-1000 ease-out" 
                  style={{ width: `${displayRate}%` }}
                ></div>
              </div>
            </div>

            {/* 工具 3: 日计划表 & Bondr */}
            <div className="bg-white p-6 rounded-[2.5rem] shadow-sm border border-black/5 flex flex-col flex-1 relative min-h-[420px]">
              <div className="flex justify-between items-center mb-5">
                <h3 className="text-xl font-black text-[#1D1D1F] flex items-baseline gap-2">
                  {selectedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} 
                </h3>
              </div>

              {/* 计划列表 */}
              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-3 pr-2 mb-4">
                {dailyPlans.length > 0 ? (
                  dailyPlans.map(plan => (
                    <div 
                      key={plan.id}
                      className={`group flex items-center gap-3 p-3.5 rounded-[1.2rem] transition-all border-2
                        ${APPLE_VIBRANT_COLORS[plan.colorIndex].bg} border-transparent
                        ${plan.done ? 'opacity-70' : ''}
                        ${formData.id === plan.id ? 'ring-2 ring-[#9D94FF] ring-offset-2' : ''}
                      `}
                    >
                      <button onClick={() => toggleDone(plan.id)} className={plan.done ? APPLE_VIBRANT_COLORS[plan.colorIndex].text : 'text-current opacity-70'}>
                        {plan.done ? <CheckCircle2 size={20} strokeWidth={3} /> : <Circle size={20} strokeWidth={3} />}
                      </button>
                      
                      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => handleEdit(plan)}>
                        <h4 className={`font-bold text-sm truncate ${plan.done ? 'line-through opacity-80' : 'text-current'}`}>
                          {plan.name}
                        </h4>
                        {plan.ddl && <p className="text-[10px] opacity-70 font-bold mt-0.5">DDL: {new Date(plan.ddl).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>}
                      </div>

                      <div className="opacity-0 group-hover:opacity-100 flex gap-1.5 transition-all">
                        <button onClick={() => handleEdit(plan)} className="p-1.5 text-current/50 hover:text-indigo-600 bg-white/40 rounded-lg"><Edit2 size={14} /></button>
                        <button onClick={() => deletePlan(plan.id)} className="p-1.5 text-current/50 hover:text-red-600 bg-white/40 rounded-lg"><Trash2 size={14} /></button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 opacity-30">
                    <CalendarDays size={32} />
                    <p className="text-xs font-black mt-3">NO PLANS FOR YUMIKO</p>
                  </div>
                )}
              </div>

              {/* Bondr 大图区域 - 缩小至200px (1:1), 沉底, SIS I LOVE U 独立在下方 */}
              <div className="mt-auto pt-2 flex flex-col items-center justify-end shrink-0">
                <div 
                  className="w-[200px] h-[200px] rounded-[2rem] overflow-hidden relative flex flex-col items-center justify-center group cursor-pointer shadow-sm border border-black/5"
                  onClick={handleRemoveImage} // 绑定三击删除云端照片
                  title="Triple-click to change photo"
                >
                  {bearImage ? (
                    <img src={bearImage} alt="Bondr" className="w-full h-full object-cover mix-blend-multiply absolute inset-0 z-0" />
                  ) : (
                    <label className="cursor-pointer w-full h-full flex flex-col items-center justify-center bg-[#F2F2F7] hover:bg-[#9D94FF]/10 transition-colors z-10 absolute inset-0">
                      <div className="w-14 h-14 bg-white rounded-full shadow-sm mb-2 flex items-center justify-center border-2 border-[#9D94FF]/30">
                        <ImageIcon size={24} className="text-[#9D94FF]" />
                      </div>
                      <span className="text-[10px] font-black text-slate-400 tracking-widest uppercase">Upload Bondr</span>
                      <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                    </label>
                  )}
                </div>
                <div className="mt-4 text-[11px] font-black text-[#9D94FF] tracking-[0.25em] uppercase">
                  SIS I LOVE U
                </div>
              </div>
            </div>

            {/* 工具 4: 放大的 新增/编辑 窗口 */}
            <div className="bg-white p-7 rounded-[2.5rem] shadow-sm border border-black/5 relative overflow-hidden">
              {formData.id && (
                <div className="absolute top-0 left-0 right-0 bg-yellow-100 text-yellow-800 text-[10px] font-black text-center py-1.5 uppercase tracking-widest flex justify-center items-center gap-2">
                  Editing Plan <button onClick={resetForm} className="text-yellow-600 hover:text-black"><X size={12}/></button>
                </div>
              )}
              <h3 className={`text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 ${formData.id ? 'mt-3 text-yellow-600' : 'text-[#9D94FF]'}`}>
                {formData.id ? <Edit2 size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={3} />}
                {formData.id ? 'Edit Yumiko\'s Plan' : 'New Plan for Yumiko'}
              </h3>
              
              <form onSubmit={handleSavePlan} className="space-y-4">
                <input 
                  required placeholder="1. What's the plan?"
                  className="w-full bg-[#F2F2F7] border-none rounded-2xl px-5 py-3.5 focus:ring-2 ring-[#9D94FF]/30 outline-none font-bold text-sm"
                  value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})}
                />
                <div className="grid grid-cols-2 gap-4">
                  <input 
                    type="datetime-local" title="2. DDL"
                    className="w-full bg-[#F2F2F7] border-none rounded-2xl px-4 py-3.5 text-xs font-black focus:ring-2 ring-[#9D94FF]/30 outline-none"
                    value={formData.ddl} onChange={(e) => setFormData({...formData, ddl: e.target.value})}
                  />
                  <input 
                    placeholder="3. Anything note?"
                    className="w-full bg-[#F2F2F7] border-none rounded-2xl px-4 py-3.5 text-xs font-bold focus:ring-2 ring-[#9D94FF]/30 outline-none"
                    value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})}
                  />
                </div>
                <button type="submit" className={`w-full text-white font-black text-sm py-4 rounded-2xl active:scale-[0.98] transition-all shadow-md mt-2
                  ${formData.id ? 'bg-yellow-400 hover:bg-yellow-500 shadow-yellow-200' : 'bg-[#9D94FF] hover:bg-[#8B82FF] shadow-indigo-200'}
                `}>
                  {formData.id ? 'Update Plan' : 'Add to Schedule'}
                </button>
              </form>
            </div>

          </div>
        </div>

        {/* ================= 弹窗 1：日历点击后的每日管理中心 ================= */}
        {isModalOpen && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
              <div className="p-8 flex justify-between items-center border-b border-black/5 bg-slate-50">
                <div>
                  <h3 className="text-2xl font-black text-[#1D1D1F]">
                    {selectedDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
                  </h3>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="bg-white p-2 rounded-full text-slate-400 hover:text-slate-600 shadow-sm"><X size={24} strokeWidth={3} /></button>
              </div>
              
              <div className="flex-1 overflow-y-auto custom-scrollbar p-8 space-y-8">
                <div className="space-y-3">
                  <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Existing Plans</label>
                  {dailyPlans.length > 0 ? dailyPlans.map(plan => (
                    <div key={plan.id} className={`flex items-center gap-4 p-4 rounded-2xl border-2 transition-all 
                      ${APPLE_VIBRANT_COLORS[plan.colorIndex].bg} border-transparent
                      ${plan.done ? 'opacity-70' : ''}
                      ${formData.id === plan.id ? 'ring-2 ring-[#9D94FF] ring-offset-2' : ''}
                    `}>
                      <button onClick={() => toggleDone(plan.id)} className={plan.done ? APPLE_VIBRANT_COLORS[plan.colorIndex].text : 'text-current opacity-70'}>
                        {plan.done ? <CheckCircle2 size={22} strokeWidth={3} /> : <Circle size={22} strokeWidth={3} />}
                      </button>
                      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => handleEdit(plan)}>
                        <h4 className={`font-bold text-sm truncate ${plan.done ? 'line-through opacity-80' : ''}`}>{plan.name}</h4>
                      </div>
                      <div className="flex gap-2 opacity-50 hover:opacity-100">
                        <button onClick={() => handleEdit(plan)} className="bg-white/40 p-1.5 rounded-lg"><Edit2 size={16} /></button>
                        <button onClick={() => deletePlan(plan.id)} className="bg-white/40 p-1.5 rounded-lg"><Trash2 size={16} /></button>
                      </div>
                    </div>
                  )) : (
                    <div className="flex flex-col items-center justify-center py-6 text-slate-400 gap-2">
                      {bearImage ? (
                        <img src={bearImage} alt="Little Bear" className="w-32 h-32 object-cover rounded-full shadow-md" />
                      ) : (
                        <div className="w-32 h-32 bg-[#F2F2F7] rounded-full border-2 border-[#9D94FF]/30 flex items-center justify-center shadow-sm">
                          <ImageIcon size={32} className="text-[#9D94FF]/50" />
                        </div>
                      )}
                      <p className="text-sm font-bold mt-2">(Sis can make plan faster pls?)</p>
                    </div>
                  )}
                </div>

                <form onSubmit={handleSavePlan} className="space-y-5 pt-6 border-t border-slate-100">
                  <div className="flex justify-between items-center mb-2">
                    <label className={`text-xs font-black uppercase tracking-widest ml-1 flex items-center gap-1.5 ${formData.id ? 'text-yellow-500' : 'text-[#9D94FF]'}`}>
                      {formData.id ? <Edit2 size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={3} />} 
                      {formData.id ? 'Edit Selected Plan' : 'New Plan Entry'}
                    </label>
                    {formData.id && (
                      <button type="button" onClick={resetForm} className="text-[10px] font-bold text-slate-400 hover:text-black bg-slate-100 px-3 py-1 rounded-full">Cancel Edit</button>
                    )}
                  </div>
                  
                  <div className="space-y-2">
                    <input 
                      required placeholder="What's the plan?"
                      className="w-full bg-[#F2F2F7] border-none rounded-2xl px-5 py-4 focus:ring-2 ring-[#9D94FF]/30 outline-none font-bold text-base"
                      value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <input 
                        type="datetime-local"
                        className="w-full bg-[#F2F2F7] border-none rounded-2xl px-4 py-4 text-xs font-black focus:ring-2 ring-[#9D94FF]/30 outline-none"
                        value={formData.ddl} onChange={(e) => setFormData({...formData, ddl: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2">
                      <input 
                        placeholder="Anything note?"
                        className="w-full bg-[#F2F2F7] border-none rounded-2xl px-4 py-4 text-xs font-bold focus:ring-2 ring-[#9D94FF]/30 outline-none"
                        value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})}
                      />
                    </div>
                  </div>

                  <button type="submit" className={`w-full text-white font-black text-lg py-4 rounded-[1.5rem] active:scale-[0.98] shadow-xl transition-all mt-4
                    ${formData.id ? 'bg-yellow-400 hover:bg-yellow-500 shadow-yellow-200' : 'bg-[#9D94FF] hover:bg-[#8B82FF] shadow-indigo-200'}
                  `}>
                    {formData.id ? 'Confirm Modification' : 'Confirm & Add'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ================= 弹窗 2：DDL 详细查看弹窗 ================= */}
        {isDdlModalOpen && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
              <div className="p-8 flex justify-between items-center border-b border-black/5 bg-slate-50">
                <div>
                  <h3 className="text-2xl font-black text-[#1D1D1F]">All Deadlines</h3>
                  <p className="text-xs font-bold text-[#9D94FF] uppercase tracking-widest mt-1">Yumiko's Active Tasks</p>
                </div>
                <button onClick={() => setIsDdlModalOpen(false)} className="bg-white p-2 rounded-full text-slate-400 hover:text-slate-600 shadow-sm"><X size={24} strokeWidth={3} /></button>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-8 space-y-4">
                {activeDeadlines.length > 0 ? activeDeadlines.map(ddl => {
                   const cd = getCountdownData(ddl.ddl);
                   return (
                     <div key={ddl.id} className={`p-5 rounded-[1.5rem] border-2 transition-all ${cd.isUrgent ? 'border-red-200 bg-[#FFF0F0]' : 'border-[#9D94FF]/20 bg-white shadow-sm'}`}>
                        <div className="flex justify-between items-start mb-2">
                           <h4 className="font-bold text-lg text-slate-800 pr-2">{ddl.name}</h4>
                           <span className={`text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-widest ${cd.isUrgent ? 'bg-red-500 text-white' : 'bg-[#9D94FF]/10 text-[#9D94FF]'}`}>
                             {cd.isUrgent ? 'URGENT' : 'ACTIVE'}
                           </span>
                        </div>
                        <div className={`text-2xl font-black tabular-countdown tracking-tight mb-2 ${cd.isUrgent ? 'text-red-500' : 'text-[#9D94FF]'}`}>
                          {cd.text}
                        </div>
                        <div className="text-xs font-bold text-slate-400 mb-1 flex items-center gap-1.5">
                          <Clock size={12}/> Target: {new Date(ddl.ddl).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute:'2-digit' })}
                        </div>
                        {ddl.note && (
                          <div className="text-xs font-medium text-slate-600 bg-black/5 p-3 rounded-xl mt-3 flex items-start gap-2">
                            <Hash size={14} className="mt-0.5 opacity-50 shrink-0"/> {ddl.note}
                          </div>
                        )}
                     </div>
                   );
                }) : (
                   <div className="text-center py-10 text-slate-400 font-bold">No active deadlines to track!</div>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
      )}
    </>
  );
}