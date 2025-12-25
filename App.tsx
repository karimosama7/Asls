
import React, { useState, useMemo, useEffect } from 'react';
import { PRODUCTION_DATA, PACKAGING_DATA, getPackageWeight, MATERIAL_WEIGHTS_DB } from './data';
import { AppTab, SelectedProduct, CalculationResult } from './types';
import * as XLSX from 'https://esm.sh/xlsx@0.18.5';

const App: React.FC = () => {
    // Authentication State
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loginError, setLoginError] = useState(false);

    // Image Slider Logic - Using the exact system generated paths for the uploaded images
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const sliderImages = [
        'input_file_0.png', // الصورة الأولى
        'input_file_1.png', // الصورة الثانية
        'input_file_2.png'  // الصورة الثالثة
    ];

    useEffect(() => {
        if (!isLoggedIn) {
            const interval = setInterval(() => {
                setCurrentImageIndex((prev) => (prev + 1) % sliderImages.length);
            }, 5000); // تبديل كل 5 ثواني لتجربة أهدأ
            return () => clearInterval(interval);
        }
    }, [isLoggedIn]);

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        // البيانات الثابتة المطلوبة
        if (username === 'admin' && password === 'alsaia2025') {
            setIsLoggedIn(true);
            setLoginError(false);
        } else {
            setLoginError(true);
        }
    };

    // App Logic States
    const [systemMode, setSystemMode] = useState<'production' | 'packaging'>('production');
    const [activeTab, setActiveTab] = useState<AppTab>(AppTab.PRODUCTION);
    const [selectedProducts, setSelectedProducts] = useState<SelectedProduct[]>([]);
    const [currentCode, setCurrentCode] = useState('');
    const [quantity, setQuantity] = useState(1000);
    const [searchTerm, setSearchTerm] = useState('');
    const [displayMode, setDisplayMode] = useState<'packages' | 'kg'>('kg');

    const sourceData = systemMode === 'production' ? PRODUCTION_DATA : PACKAGING_DATA;

    const handleSystemModeChange = (mode: 'production' | 'packaging') => {
        setSystemMode(mode);
        setSelectedProducts([]);
        setDisplayMode(mode === 'production' ? 'kg' : 'packages');
    };

    const handleAdd = (code?: string, type?: 'production' | 'packaging', qty?: number) => {
        const targetCode = code || currentCode;
        const targetType = type || systemMode;
        const targetQty = qty || quantity;

        if (!targetCode || targetQty <= 0) return;
        
        const dataSet = targetType === 'production' ? PRODUCTION_DATA : PACKAGING_DATA;
        const prod = dataSet[targetCode];
        
        if (!prod) return;

        setSelectedProducts(prev => [...prev, {
            code: targetCode,
            name: prod.name,
            quantity: targetQty,
            unit: prod.unit,
            type: targetType
        }]);
        if (!code) setCurrentCode('');
    };

    const results = useMemo(() => {
        const map: Record<string, CalculationResult> = {};
        selectedProducts.forEach(p => {
            const data = p.type === 'production' ? PRODUCTION_DATA[p.code] : PACKAGING_DATA[p.code];
            if (!data) return;

            data.components.forEach(comp => {
                const key = comp.code;
                const amount = p.type === 'production' ? comp.ratio * (p.quantity / 1000) : comp.ratio * p.quantity;

                if (!map[key]) {
                    const weight = getPackageWeight(comp.code, comp.name, comp.unit);
                    map[key] = {
                        code: comp.code,
                        name: comp.name,
                        unit: comp.unit,
                        totalQuantity: 0,
                        packageWeight: weight,
                        totalKg: 0,
                        usedIn: []
                    };
                }

                map[key].totalQuantity += amount;
                map[key].totalKg! += amount * (map[key].packageWeight || 1);
                map[key].usedIn.push({ productName: p.name, quantity: p.quantity, amount, unit: comp.unit });
            });
        });
        return Object.values(map).sort((a, b) => (b.totalQuantity || 0) - (a.totalQuantity || 0));
    }, [selectedProducts]);

    const exportReport = () => {
        if (selectedProducts.length === 0) return;
        let txt = `\ufeff🏭 تقرير شركة الساقية للصناعات\n📅 التاريخ: ${new Date().toLocaleString('ar-EG')}\n`;
        txt += `==========================================\n`;
        txt += `📦 الأصناف المطلوبة:\n`;
        selectedProducts.forEach(p => txt += `  • ${p.name} [${p.code}]: ${p.quantity} ${p.unit}\n`);
        txt += `\n⚖️ قائمة احتياجات التشغيل:\n`;
        txt += `------------------------------------------\n`;
        results.forEach((r, i) => {
            txt += `${i + 1}. ${r.name}\n`;
            txt += `   الكمية: ${r.totalQuantity.toFixed(3)} ${r.unit}`;
            if (systemMode === 'production' && r.totalKg! > 0) txt += ` (${r.totalKg!.toFixed(2)} كجم)`;
            txt += `\n`;
        });
        
        const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `تقرير_الساقية_${systemMode}_${Date.now()}.txt`;
        link.click();
    };

    const exportExcel = () => {
        if (results.length === 0) return;
        let excelData: any[] = [];
        let sheetName = "البيانات";

        if (systemMode === 'production') {
            excelData = results.map((res, index) => ({
                "م": index + 1,
                "الخامة": res.name,
                "الكمية (كجم)": parseFloat(res.totalKg?.toFixed(2) || "0")
            }));
            sheetName = "الخامات";
        } else {
            excelData = results.map((res) => ({
                "نوع الصنف": res.name,
                "الكمية": `عدد ${res.totalQuantity.toFixed(3)} ${res.name}`,
                "الكمية العددية": parseFloat(res.totalQuantity.toFixed(3)),
                "الوحدة": res.unit
            }));
            const totalNumeric = results.reduce((sum, item) => sum + item.totalQuantity, 0);
            excelData.push({
                "نوع الصنف": "الإجمالي",
                "الكمية": `${totalNumeric.toFixed(3)} الإجمالي`,
                "الكمية العددية": parseFloat(totalNumeric.toFixed(3)),
                "الوحدة": "إجمالي"
            });
            sheetName = "مستلزمات التعبئة";
        }

        const ws = XLSX.utils.json_to_sheet(excelData);
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ RTL: true });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
        XLSX.writeFile(wb, `سجل_الساقية_${systemMode}_${Date.now()}.xlsx`);
    };

    const LogoComponent = ({ light = false }: { light?: boolean }) => (
        <div className="flex flex-col items-center justify-center">
            <span className={`text-3xl font-black ${light ? 'text-green-400' : 'text-green-600'} tracking-tighter drop-shadow-sm`}>الساقية</span>
            <span className={`text-[11px] font-black uppercase tracking-widest ${light ? 'text-white' : 'text-slate-900'}`}>للصناعات الزراعية</span>
        </div>
    );

    const filteredSearch = useMemo(() => {
        if (!searchTerm) return [];
        const resultsArray: Array<any> = [];
        Object.values(PRODUCTION_DATA).forEach(p => {
            if (p.name.includes(searchTerm) || p.code.includes(searchTerm)) {
                resultsArray.push({ ...p, source: 'production' });
            }
        });
        Object.values(PACKAGING_DATA).forEach(p => {
            if (p.name.includes(searchTerm) || p.code.includes(searchTerm)) {
                resultsArray.push({ ...p, source: 'packaging' });
            }
        });
        return resultsArray;
    }, [searchTerm]);

    // LOGIN PAGE VIEW
    if (!isLoggedIn) {
        return (
            <div className="min-h-screen bg-slate-950 flex flex-col font-sans overflow-x-hidden" dir="rtl">
                {/* Image Slider - Full Screen Experience */}
                <div className="relative h-[50vh] md:h-[65vh] w-full bg-slate-900">
                    {sliderImages.map((img, idx) => (
                        <div
                            key={idx}
                            className={`absolute inset-0 w-full h-full transition-opacity duration-1000 ease-in-out ${idx === currentImageIndex ? 'opacity-100 z-10' : 'opacity-0 z-0'}`}
                        >
                            <img 
                                src={img} 
                                alt={`Slide ${idx}`} 
                                className="w-full h-full object-cover" 
                                style={{ filter: 'brightness(0.6) contrast(1.1)' }}
                            />
                            {/* Improved readable overlay */}
                            <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-slate-950"></div>
                        </div>
                    ))}
                    
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-white px-4 text-center z-20">
                        <h1 className="text-5xl md:text-8xl font-black mb-4 tracking-tighter text-white drop-shadow-[0_10px_10px_rgba(0,0,0,0.9)]">
                            <span className="text-green-500">الساقية</span> للصناعات
                        </h1>
                        <p className="text-xl md:text-3xl font-bold bg-black/40 backdrop-blur-sm px-6 py-2 rounded-full border border-white/10 shadow-2xl">
                            نظام الإدارة والإنتاج المتطور
                        </p>
                        
                        {/* Slide Indicators */}
                        <div className="mt-12 flex gap-3">
                            {sliderImages.map((_, idx) => (
                                <div key={idx} className={`h-2 rounded-full transition-all duration-700 ${idx === currentImageIndex ? 'bg-green-50 w-16 shadow-[0_0_15px_rgba(34,197,94,0.8)]' : 'bg-white/20 w-4'}`}></div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Login Form - Better Contrast & Visuals */}
                <div className="flex-1 container mx-auto px-4 -mt-24 z-30 flex flex-col items-center pb-24">
                    <div className="bg-white w-full max-w-lg p-12 rounded-[50px] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.8)] border-t-[12px] border-green-600 animate-slideUp relative overflow-hidden">
                        {/* Decorative element */}
                        <div className="absolute -top-10 -right-10 w-40 h-40 bg-green-50 rounded-full blur-3xl opacity-50"></div>
                        
                        <div className="flex flex-col items-center mb-12 relative">
                            <LogoComponent />
                            <h2 className="text-3xl font-black mt-8 text-slate-950 tracking-tight">بوابة الموظفين</h2>
                            <p className="text-slate-500 font-bold mt-2">قم بتسجيل الدخول للمتابعة</p>
                        </div>

                        <form onSubmit={handleLogin} className="space-y-8 relative">
                            <div>
                                <label className="block text-sm font-black text-slate-900 mb-3 mr-2">اسم المستخدم</label>
                                <input
                                    type="text"
                                    required
                                    autoComplete="username"
                                    className="w-full p-5 bg-slate-50 border-2 border-slate-200 rounded-3xl font-black text-slate-950 outline-none focus:border-green-600 focus:bg-white focus:ring-4 focus:ring-green-500/10 transition-all text-center text-xl shadow-inner"
                                    placeholder="Username"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-black text-slate-900 mb-3 mr-2">كلمة المرور</label>
                                <input
                                    type="password"
                                    required
                                    autoComplete="current-password"
                                    className="w-full p-5 bg-slate-50 border-2 border-slate-200 rounded-3xl font-black text-slate-950 outline-none focus:border-green-600 focus:bg-white focus:ring-4 focus:ring-green-500/10 transition-all text-center text-xl shadow-inner"
                                    placeholder="Password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                />
                            </div>

                            {loginError && (
                                <div className="bg-red-50 text-red-700 p-5 rounded-3xl text-sm font-black text-center border-2 border-red-200 animate-shake flex items-center justify-center gap-2">
                                    <span>⚠️</span> بيانات الدخول غير صحيحة، حاول مجدداً
                                </div>
                            )}

                            <button
                                type="submit"
                                className="w-full bg-slate-950 text-white py-6 rounded-3xl font-black text-2xl hover:bg-green-600 transition-all border-b-[8px] border-slate-800 hover:border-green-800 active:translate-y-2 active:border-b-0 shadow-2xl group"
                            >
                                <span className="group-active:scale-95 transition-transform inline-block">دخول للنظام 🚀</span>
                            </button>
                        </form>

                        <div className="mt-12 pt-10 border-t-2 border-slate-100 text-center">
                            <p className="text-[11px] text-slate-400 font-black uppercase tracking-[0.25em]">
                                Al Saqia Industries Mgmt System v2.2
                            </p>
                        </div>
                    </div>
                </div>
                
                <style>{`
                    @keyframes slideUp { from { opacity: 0; transform: translateY(80px); } to { opacity: 1; transform: translateY(0); } }
                    @keyframes shake { 0%, 100% { transform: translateX(0); } 10%, 30%, 50%, 70%, 90% { transform: translateX(-8px); } 20%, 40%, 60%, 80% { transform: translateX(8px); } }
                    .animate-slideUp { animation: slideUp 0.9s cubic-bezier(0.19, 1, 0.22, 1); }
                    .animate-shake { animation: shake 0.5s ease-in-out; }
                `}</style>
            </div>
        );
    }

    // MAIN APP VIEW
    return (
        <div className="min-h-screen bg-slate-50 text-right pb-32 flex flex-col" dir="rtl">
            {/* Header Desktop */}
            <header className="bg-white text-slate-950 border-b-4 border-green-600 shadow-xl hidden md:block sticky top-0 z-50">
                <div className="container mx-auto px-6 py-4 flex justify-between items-center">
                    <LogoComponent />
                    <div className="flex items-center gap-8">
                        <div className="flex bg-slate-100 p-1.5 rounded-3xl border-2 border-slate-200">
                            <button 
                                onClick={() => handleSystemModeChange('production')}
                                className={`px-12 py-3.5 text-base font-black rounded-2xl transition-all ${systemMode === 'production' ? 'bg-slate-950 text-green-400 shadow-xl scale-105' : 'text-slate-500 hover:text-slate-950'}`}
                            >
                                🏗️ الإنتاج
                            </button>
                            <button 
                                onClick={() => handleSystemModeChange('packaging')}
                                className={`px-12 py-3.5 text-base font-black rounded-2xl transition-all ${systemMode === 'packaging' ? 'bg-slate-950 text-green-400 shadow-xl scale-105' : 'text-slate-500 hover:text-slate-950'}`}
                            >
                                📦 التعبئة
                            </button>
                        </div>

                        {selectedProducts.length > 0 && (
                            <div className="flex gap-3">
                                <button onClick={exportExcel} className="bg-emerald-800 text-white px-6 py-3 rounded-2xl font-black text-sm hover:bg-black transition-all border-b-4 border-emerald-950 active:scale-95">📊 Excel</button>
                                <button onClick={exportReport} className="bg-green-600 text-white px-6 py-3 rounded-2xl font-black text-sm hover:bg-black transition-all border-b-4 border-green-800 active:scale-95">📥 تقرير</button>
                            </div>
                        )}
                        <button onClick={() => setIsLoggedIn(false)} className="bg-red-50 text-red-600 p-3.5 rounded-2xl hover:bg-red-600 hover:text-white transition-all shadow-sm">
                           <span className="text-xs font-black">خروج</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Mobile Title Bar */}
            <div className="md:hidden bg-white p-4 border-b-4 border-green-600 flex flex-col items-center shadow-md sticky top-0 z-50">
                <LogoComponent />
                <div className="flex w-full mt-4 bg-slate-100 p-1.5 rounded-2xl border-2 border-slate-200">
                    <button onClick={() => handleSystemModeChange('production')} className={`flex-1 py-3 text-xs font-black rounded-xl transition-all ${systemMode === 'production' ? 'bg-slate-950 text-green-400 shadow-md' : 'text-slate-600'}`}>🏗️ الإنتاج</button>
                    <button onClick={() => handleSystemModeChange('packaging')} className={`flex-1 py-3 text-xs font-black rounded-xl transition-all ${systemMode === 'packaging' ? 'bg-slate-950 text-green-400 shadow-md' : 'text-slate-600'}`}>📦 التعبئة</button>
                </div>
            </div>

            <main className="container mx-auto px-4 mt-12 max-w-7xl flex-1">
                {/* High Contrast Tabs */}
                <div className="hidden md:flex flex-wrap gap-4 mb-12">
                    {[
                        { id: AppTab.PRODUCTION, label: 'الحاسبة الذكية', icon: '🧮' },
                        { id: AppTab.PRODUCTS, label: 'سجل الأصناف', icon: '📋' },
                        { id: AppTab.WEIGHTS, label: 'ميزان المواد', icon: '⚖️' },
                        { id: AppTab.SEARCH, label: 'البحث السريع', icon: '🔍' }
                    ].map(tab => (
                        <button 
                            key={tab.id} 
                            onClick={() => setActiveTab(tab.id)} 
                            className={`flex items-center gap-4 px-12 py-6 rounded-[30px] font-black transition-all shadow-lg border-2 ${activeTab === tab.id ? 'bg-slate-950 text-green-400 border-green-500 scale-105' : 'bg-white text-slate-800 border-slate-200 hover:border-slate-950'}`}
                        >
                            <span className="text-3xl">{tab.icon}</span>
                            <span className="text-lg">{tab.label}</span>
                        </button>
                    ))}
                </div>

                {activeTab === AppTab.PRODUCTION && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                        <div className="lg:col-span-4 space-y-10">
                            <div className="bg-white p-10 rounded-[45px] border-2 border-slate-200 shadow-2xl relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-24 h-1 bg-green-500"></div>
                                <h3 className="text-2xl font-black mb-10 text-slate-950 border-r-8 border-green-600 pr-5">إضافة طلبية عمل</h3>
                                <div className="space-y-8">
                                    <div>
                                        <label className="block text-xs font-black text-slate-500 mb-3 mr-1 uppercase tracking-widest">تحديد المنتج المصنع</label>
                                        <select className="w-full p-6 bg-slate-50 border-2 border-slate-200 rounded-[25px] font-black text-slate-950 outline-none focus:border-green-600 focus:ring-4 focus:ring-green-500/5 transition-all text-lg shadow-sm" value={currentCode} onChange={(e) => setCurrentCode(e.target.value)}>
                                            <option value="">--- اختر الصنف من هنا ---</option>
                                            {Object.values(sourceData).map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-black text-slate-500 mb-3 mr-1 uppercase tracking-widest">الكمية الإجمالية</label>
                                        <div className="relative">
                                            <input type="number" className="w-full p-8 bg-slate-950 text-green-400 border-4 border-slate-900 rounded-[35px] text-center font-black text-6xl focus:border-green-500 transition-all shadow-2xl" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
                                            <div className="absolute bottom-4 right-8 text-xs font-black text-slate-500 uppercase">Input Value</div>
                                        </div>
                                        <button onClick={() => handleAdd()} className="w-full bg-green-600 text-white mt-8 py-7 rounded-[30px] font-black text-2xl hover:bg-slate-950 transition-all border-b-[10px] border-green-800 hover:border-slate-800 active:translate-y-2 active:border-b-0 shadow-xl shadow-green-500/20">إضافة للتشغيل 🚀</button>
                                    </div>
                                </div>
                            </div>
                            
                            {selectedProducts.length > 0 && (
                                <div className="bg-slate-950 p-10 rounded-[45px] text-white shadow-[0_30px_60px_-15px_rgba(0,0,0,0.5)] border-t-[10px] border-green-500">
                                    <div className="flex justify-between items-center mb-10 border-b border-white/10 pb-6">
                                        <h3 className="font-black text-green-400 text-base tracking-widest uppercase">قائمة التشغيل الحالية</h3>
                                        <button onClick={() => setSelectedProducts([])} className="bg-red-500/10 text-red-500 px-4 py-2 rounded-2xl text-xs font-black border border-red-500/20 hover:bg-red-600 hover:text-white transition-all">تفريغ 🗑️</button>
                                    </div>
                                    <div className="space-y-5 max-h-[450px] overflow-y-auto pl-3 custom-scroll">
                                        {selectedProducts.map((p, i) => (
                                            <div key={i} className="flex justify-between items-center p-6 bg-white/5 rounded-[25px] border border-white/10 group hover:border-green-500/40 hover:bg-white/10 transition-all">
                                                <div className="flex flex-col">
                                                    <span className="font-black text-lg text-white mb-1">{p.name}</span>
                                                    <span className="text-sm text-green-500 font-black tracking-wide">{p.quantity.toLocaleString()} {p.unit}</span>
                                                </div>
                                                <button onClick={() => setSelectedProducts(selectedProducts.filter((_, idx) => idx !== i))} className="bg-white/5 p-3 rounded-2xl text-red-500 hover:bg-red-500 hover:text-white transition-all">
                                                    <span className="text-xl">✕</span>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                        
                        <div className="lg:col-span-8">
                            {results.length > 0 ? (
                                <div className="bg-white rounded-[55px] shadow-2xl border-2 border-slate-200 overflow-hidden animate-fadeIn">
                                    <div className="bg-slate-950 text-white p-10 flex flex-col sm:flex-row justify-between items-center gap-8 border-b-8 border-green-600">
                                        <div className="flex flex-col items-center sm:items-start">
                                            <h2 className="text-3xl font-black text-green-400 leading-none mb-2">احتياجات الخامات</h2>
                                            <p className="text-slate-500 font-bold text-xs uppercase tracking-widest">Raw Material Net Requirements</p>
                                        </div>
                                        {systemMode === 'production' && (
                                            <div className="flex bg-white/5 p-2 rounded-[25px] border border-white/10 backdrop-blur-md">
                                                <button onClick={() => setDisplayMode('kg')} className={`px-12 py-4 rounded-2xl text-base font-black transition-all ${displayMode === 'kg' ? 'bg-green-600 text-white shadow-2xl scale-105' : 'text-slate-400 hover:text-white'}`}>كجم (KG)</button>
                                                <button onClick={() => setDisplayMode('packages')} className={`px-12 py-4 rounded-2xl text-base font-black transition-all ${displayMode === 'packages' ? 'bg-green-600 text-white shadow-2xl scale-105' : 'text-slate-400 hover:text-white'}`}>وحدات</button>
                                            </div>
                                        )}
                                    </div>
                                    <div className="p-10 grid grid-cols-1 md:grid-cols-2 gap-10 bg-slate-50/40">
                                        {results.map((res, idx) => (
                                            <div key={idx} className="p-10 border-2 border-slate-200 bg-white rounded-[45px] hover:border-green-600 transition-all shadow-sm hover:shadow-2xl group relative overflow-hidden">
                                                <div className="absolute top-0 left-0 w-3 h-full bg-slate-100 group-hover:bg-green-500 transition-colors"></div>
                                                <div className="flex justify-between items-start mb-8 border-b border-slate-100 pb-6">
                                                    <h4 className="font-black text-slate-950 text-2xl leading-tight">{res.name}</h4>
                                                    <span className="text-xs font-black bg-slate-950 text-white px-4 py-2 rounded-2xl tracking-widest">#{res.code}</span>
                                                </div>
                                                <div className="flex items-baseline gap-4">
                                                    <span className="text-7xl font-black text-slate-950 tracking-tighter group-hover:text-green-600 transition-colors">
                                                        {systemMode === 'production' ? (displayMode === 'kg' ? res.totalKg?.toFixed(2) : res.totalQuantity.toFixed(3)) : res.totalQuantity.toFixed(3)}
                                                    </span>
                                                    <span className="text-xl font-black text-slate-400 uppercase tracking-widest">
                                                        {systemMode === 'production' ? (displayMode === 'kg' ? 'كجم' : res.unit) : res.unit}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="h-[600px] flex flex-col items-center justify-center bg-white rounded-[60px] border-4 border-dashed border-slate-200 animate-pulse">
                                    <div className="w-32 h-32 bg-slate-50 rounded-full flex items-center justify-center mb-10 shadow-inner">
                                        <span className="text-7xl">🧪</span>
                                    </div>
                                    <p className="font-black text-4xl text-slate-300 tracking-[0.2em] uppercase text-center leading-relaxed">
                                        بانتظار إضافة الأصناف<br/><span className="text-lg tracking-normal text-slate-200">سيظهر تحليل الخامات هنا فور الإضافة</span>
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Other Tabs with Dark Borders and Clear Text */}
                {activeTab === AppTab.PRODUCTS && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12 animate-fadeIn pb-20">
                        {Object.values(sourceData).map(p => (
                            <div key={p.code} className="bg-white border-2 border-slate-200 rounded-[50px] shadow-xl overflow-hidden hover:border-slate-950 transition-all hover:shadow-2xl group">
                                <div className="bg-slate-950 text-white p-8 border-b-8 border-green-600 flex justify-between items-center group-hover:bg-black transition-colors">
                                    <h3 className="font-black text-2xl text-green-400">{p.name}</h3>
                                    <span className="text-xs font-black bg-white/10 px-4 py-2 rounded-2xl backdrop-blur-md">#{p.code}</span>
                                </div>
                                <div className="p-10 space-y-5 bg-slate-50/20">
                                    {p.components.map((c, i) => (
                                        <div key={i} className="flex justify-between items-center text-base p-5 bg-white border-2 border-slate-100 rounded-3xl shadow-sm hover:border-green-300 transition-all">
                                            <span className="font-black text-slate-900">{c.name}</span>
                                            <span className="font-black text-green-800 bg-green-100 px-4 py-2 rounded-2xl border-2 border-green-200 shadow-sm">{c.ratio} {c.unit}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {activeTab === AppTab.WEIGHTS && (
                    <div className="bg-white border-2 border-slate-200 rounded-[60px] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.15)] overflow-hidden animate-fadeIn max-w-5xl mx-auto mb-20">
                        <div className="p-16 bg-slate-950 text-white border-b-[15px] border-green-600 text-center">
                            <h2 className="text-6xl font-black text-green-500 mb-4 tracking-tighter">سجل الأوزان المعياري</h2>
                            <p className="text-slate-500 font-black uppercase tracking-[0.5em] text-sm">Material Master Weight Records</p>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-right">
                                <thead className="bg-slate-100 border-b-4 border-slate-200 text-slate-950">
                                    <tr>
                                        <th className="p-12 text-xl uppercase font-black">كود الخامة</th>
                                        <th className="p-12 text-center text-xl font-black">الوزن الافتراضي (كجم)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y-2 divide-slate-100">
                                    {Object.entries(MATERIAL_WEIGHTS_DB).map(([code, weight]) => (
                                        <tr key={code} className="hover:bg-green-50/60 transition-colors group">
                                            <td className="p-12 font-mono text-2xl text-slate-400 group-hover:text-slate-950 font-black tracking-widest transition-colors">#{code}</td>
                                            <td className="p-12 text-center text-6xl font-black text-slate-950 group-hover:text-green-600 transition-colors">{weight}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === AppTab.SEARCH && (
                    <div className="space-y-16 animate-fadeIn max-w-6xl mx-auto pb-20">
                        <div className="shadow-[0_40px_80px_-20px_rgba(0,0,0,0.2)] border-2 border-slate-200 rounded-[50px] overflow-hidden flex bg-white focus-within:border-slate-950 focus-within:ring-[15px] focus-within:ring-green-500/5 transition-all">
                            <span className="bg-slate-950 text-green-500 p-12 text-5xl flex items-center shadow-inner">🔍</span>
                            <input 
                                type="text" 
                                className="w-full p-12 text-4xl font-black outline-none placeholder:text-slate-200 text-slate-950" 
                                placeholder="ابحث باسم الصنف أو الباركود..." 
                                value={searchTerm} 
                                onChange={(e) => setSearchTerm(e.target.value)} 
                            />
                        </div>
                        {searchTerm && (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-12">
                                {filteredSearch.map(p => (
                                    <div key={p.code} className="bg-white border-2 border-slate-200 rounded-[55px] p-12 hover:-translate-y-4 transition-all shadow-2xl relative overflow-hidden group hover:border-slate-950">
                                        <div className="absolute top-0 left-0 w-4 h-full bg-green-500"></div>
                                        <span className={`text-sm px-6 py-2.5 rounded-full font-black mb-10 inline-block border-2 ${p.source === 'production' ? 'bg-green-50 text-green-900 border-green-200' : 'bg-blue-50 text-blue-900 border-blue-200'}`}>
                                            {p.source === 'production' ? '🏗️ قسم الإنتاج' : '📦 قسم التعبئة'}
                                        </span>
                                        <h3 className="font-black text-3xl mb-12 leading-tight text-slate-950">{p.name}</h3>
                                        <button 
                                            onClick={() => handleAdd(p.code, p.source, 1000)} 
                                            className="w-full bg-slate-950 text-green-400 py-6 rounded-[30px] font-black text-xl hover:bg-green-600 hover:text-white transition-all active:scale-95 shadow-2xl"
                                        >
                                            إضافة لطلبية اليوم ⚡
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </main>

            <footer className="bg-slate-950 text-slate-500 py-20 mt-32 text-center border-t-[15px] border-green-600">
                <div className="container mx-auto px-4">
                    <p className="font-black text-base uppercase tracking-[0.5em] mb-8 text-green-500">Agricultural Industries Management System</p>
                    <div className="flex flex-col md:flex-row items-center justify-center gap-4 mb-8">
                        <p className="font-black text-2xl uppercase tracking-widest text-white">Designed & Built by</p>
                        <span className="text-3xl font-black text-green-500 bg-white/5 px-8 py-3 rounded-full border border-white/10 shadow-2xl">Eng. Mahmoud Fouad</span>
                    </div>
                    <p className="text-sm opacity-30 mt-12 font-mono tracking-tighter">© {new Date().getFullYear()} ALSAQIA INDUSTRIES - ALL STRATEGIC DATA PROTECTED</p>
                </div>
            </footer>

            {/* Mobile Bottom Navigation */}
            <div className="md:hidden fixed bottom-0 left-0 right-0 z-[100] bg-slate-950 text-white border-t-4 border-green-600 shadow-[0_-15px_40px_rgba(0,0,0,0.6)]">
                <nav className="flex justify-around items-center h-24 px-6">
                    <button onClick={() => setActiveTab(AppTab.PRODUCTION)} className={`flex flex-col items-center flex-1 transition-all ${activeTab === AppTab.PRODUCTION ? 'text-green-400 scale-110' : 'text-slate-600'}`}>
                        <span className="text-4xl">🧮</span><span className="text-[10px] font-black mt-1">الحاسبة</span>
                    </button>
                    <button onClick={() => setActiveTab(AppTab.PRODUCTS)} className={`flex flex-col items-center flex-1 transition-all ${activeTab === AppTab.PRODUCTS ? 'text-green-400 scale-110' : 'text-slate-600'}`}>
                        <span className="text-4xl">📋</span><span className="text-[10px] font-black mt-1">الأصناف</span>
                    </button>
                    <button onClick={() => setActiveTab(AppTab.SEARCH)} className={`flex flex-col items-center flex-1 transition-all ${activeTab === AppTab.SEARCH ? 'text-green-400 scale-110' : 'text-slate-600'}`}>
                        <span className="text-4xl">🔍</span><span className="text-[10px] font-black mt-1">بحث</span>
                    </button>
                    {/* Added Excel Export Button to Mobile Bar */}
                    <button onClick={exportExcel} className={`flex flex-col items-center flex-1 transition-all text-emerald-500 hover:text-white`}>
                        <span className="text-4xl">📊</span><span className="text-[10px] font-black mt-1 text-emerald-400">Excel</span>
                    </button>
                    <div className="px-4">
                        <button onClick={exportReport} className="flex items-center justify-center bg-green-600 h-20 w-20 rounded-full -mt-16 border-[8px] border-slate-950 shadow-2xl active:scale-90 transition-all">
                            <span className="text-3xl text-slate-950">📥</span>
                        </button>
                    </div>
                </nav>
            </div>
            
            <style>{`
                .animate-fadeIn { animation: fadeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1); }
                @keyframes fadeIn { from { opacity: 0; transform: translateY(30px); } to { opacity: 1; transform: translateY(0); } }
                ::-webkit-scrollbar { width: 8px; }
                ::-webkit-scrollbar-thumb { background: #16a34a; border-radius: 10px; }
                ::-webkit-scrollbar-track { background: #020617; }
                .custom-scroll::-webkit-scrollbar { width: 4px; }
                .custom-scroll::-webkit-scrollbar-thumb { background: #22c55e; }
            `}</style>
        </div>
    );
};

export default App;
