import { useEffect, useState, useMemo } from 'react';
import { ApiStatus } from '../types';
import NewsTable from './NewsTable';
import { RefreshCw, Download, FileSpreadsheet, AlertCircle, Activity, BarChart2 } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BarChart, Bar, ResponsiveContainer, Tooltip as RechartsTooltip, PieChart, Pie, Cell, XAxis } from 'recharts';

const SENTIMENT_COLORS = {
  Positif: '#1D9E75', // Hijau tua HTML
  Netral: '#B4B2A9',  // Abu-abu
  Negatif: '#E24B4A', // Merah
};

export default function Dashboard() {
  const [data, setData] = useState<ApiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [trendPeriod, setTrendPeriod] = useState<string | number>(180);
  const [mediaType, setMediaType] = useState<'lokal' | 'nasional'>('lokal');

  const fetchStatus = async () => {
    try {
      const res = await fetch(`/api/news?type=${mediaType}`);
      if (!res.ok) throw new Error('Failed to fetch data');
      const json = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error occurred');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchStatus();
  }, [mediaType]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (data?.status === 'scraping') {
        fetchStatus();
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [data?.status, mediaType]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetch(`/api/news/refresh?type=${mediaType}`, { method: 'POST' });
      fetchStatus();
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(() => setRefreshing(false), 1000);
    }
  };

  const handleExportCSV = () => {
    if (!data?.data || data.data.length === 0) return;
    const headers = ["Tanggal", "Media", "Judul", "Sentimen", "Strategi Komunikasi", "Link"];
    const rows = data.data.map(d => [
      d.date, 
      d.source, 
      `"${d.title.replace(/"/g, '""')}"`, 
      d.sentiment, 
      `"${(d.strategy || '').replace(/"/g, '""')}"`, 
      d.link
    ]);
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Laporan_Sentimen_${mediaType}_Buton.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    if (!data?.data || data.data.length === 0) return;
    const doc = new jsPDF('landscape');
    
    doc.setFontSize(16);
    doc.text(`Laporan Sentimen Media ${mediaType === 'lokal' ? 'Lokal' : 'Nasional'} - Kabupaten Buton`, 14, 15);
    doc.setFontSize(10);
    doc.text(`Dicetak pada: ${new Date().toLocaleString()}`, 14, 22);

    autoTable(doc, {
      startY: 28,
      head: [['Tanggal', 'Media', 'Berita & Sentimen', 'Rekomendasi Strategi']],
      body: data.data.map(d => [
        d.date.substring(0, 10), 
        d.source, 
        `${d.title}\n\n[${d.sentiment}]`, 
        d.strategy || '-'
      ]),
      styles: { fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 25 },
        1: { cellWidth: 35 },
        2: { cellWidth: 100 },
        3: { cellWidth: 'auto' }
      }
    });

    doc.save(`Laporan_Sentimen_${mediaType}_Buton.pdf`);
  };

  const stats = {
    total: data?.data.length || 0,
    positif: data?.data.filter(d => d.sentiment === 'Positif').length || 0,
    negatif: data?.data.filter(d => d.sentiment === 'Negatif').length || 0,
    netral: data?.data.filter(d => d.sentiment === 'Netral').length || 0,
  };

  const sentimentsForDonut = [
    { name: 'Positif', value: stats.positif },
    { name: 'Netral', value: stats.netral },
    { name: 'Negatif', value: stats.negatif }
  ];

  const trendData = useMemo(() => {
    if (!data?.data) return [];
    const dates: Record<string, any> = {};

    const today = new Date();
    let cutoffDate = new Date(today);
    
    if (typeof trendPeriod === 'string') {
      // It's a year string like '2026'
      const year = parseInt(trendPeriod, 10);
      const startOfYear = new Date(year, 0, 1);
      const endOfYear = new Date(year, 11, 31);
      
      cutoffDate = startOfYear;
      
      // Initialize all dates in that year up to today or end of year
      let currentDate = new Date(startOfYear);
      const lastDate = endOfYear < today ? endOfYear : today;
      
      while (currentDate <= lastDate) {
        const yyyy = currentDate.getFullYear();
        const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
        const dd = String(currentDate.getDate()).padStart(2, '0');
        const dateStr = `${yyyy}-${mm}-${dd}`;
        dates[dateStr] = { date: dateStr, Positif: 0, Negatif: 0, Netral: 0 };
        currentDate.setDate(currentDate.getDate() + 1);
      }
      
      data.data.forEach(item => {
        try {
          const itemDate = new Date(item.date);
          if (!isNaN(itemDate.getTime()) && itemDate.getFullYear() === year) {
            const yyyy = itemDate.getFullYear();
            const mm = String(itemDate.getMonth() + 1).padStart(2, '0');
            const dd = String(itemDate.getDate()).padStart(2, '0');
            const d = `${yyyy}-${mm}-${dd}`;
            
            if (dates[d]) {
              dates[d][item.sentiment]++;
            }
          }
        } catch (e) {
          // Fallback for unparseable dates
          const d = item.date.substring(0, 10);
          if (dates[d] && d.startsWith(trendPeriod)) {
             dates[d][item.sentiment]++;
          }
        }
      });
      
    } else {
       // Generate dates for the selected past days period
      for (let i = trendPeriod as number; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const dateStr = `${yyyy}-${mm}-${dd}`;
        dates[dateStr] = { date: dateStr, Positif: 0, Negatif: 0, Netral: 0 };
      }

      cutoffDate.setDate(today.getDate() - (trendPeriod as number));
      cutoffDate.setHours(0, 0, 0, 0);

      data.data.forEach(item => {
        try {
          const itemDate = new Date(item.date);
          if (!isNaN(itemDate.getTime()) && itemDate >= cutoffDate) {
            const yyyy = itemDate.getFullYear();
            const mm = String(itemDate.getMonth() + 1).padStart(2, '0');
            const dd = String(itemDate.getDate()).padStart(2, '0');
            const d = `${yyyy}-${mm}-${dd}`;
            
            if (dates[d]) {
              dates[d][item.sentiment]++;
            }
          }
        } catch (e) {
          // Fallback for unparseable dates
          const d = item.date.substring(0, 10);
          if (dates[d]) {
             dates[d][item.sentiment]++;
          }
        }
      });
    }

    return Object.values(dates).sort((a: any, b: any) => a.date.localeCompare(b.date));
  }, [data, trendPeriod]);

  const mediaData = useMemo(() => {
    if (!data?.data) return [];
    const sources: Record<string, number> = {};
    data.data.forEach(item => {
      if(!sources[item.source]) sources[item.source] = 0;
      sources[item.source]++;
    });
    return Object.entries(sources).map(([name, val]) => ({name, val})).sort((a,b)=>b.val - a.val).slice(0, 7);
  }, [data]);

  const keywordData = useMemo(() => {
     if (!data?.data) return [];
     const kw: Record<string, any> = {};
     data.data.forEach(item => {
       const keywordsStr = item.keywords_matched || "";
       let keywords = keywordsStr.split(',').map(k=>k.trim());
       keywords.forEach(k => {
         if(!k) return;
         if(!kw[k]) kw[k] = { name: k, count: 0, Positif: 0, Negatif: 0, Netral: 0 };
         kw[k].count++;
         kw[k][item.sentiment]++;
       });
     });
     return Object.values(kw).sort((a:any,b:any) => b.count - a.count).slice(0, 8); 
  }, [data]);

  return (
    <div className="flex h-screen w-full bg-[#f4f5f7] overflow-hidden font-sans text-slate-900">
      
      {/* Sidebar Navigation */}
      <aside className="w-20 bg-slate-900 flex flex-col items-center py-8 gap-10 shrink-0">
        <div className="w-10 h-10 bg-indigo-500 rounded-xl flex items-center justify-center shadow-lg">
          <div className="w-6 h-6 border-2 border-white rounded-sm"></div>
        </div>
        <nav className="flex flex-col gap-8">
          <div className="p-3 text-white bg-slate-800 rounded-xl cursor-pointer">
            <Activity className="w-6 h-6" />
          </div>
          <div className="p-3 text-slate-400 hover:text-white cursor-pointer transition-colors opacity-50">
            <BarChart2 className="w-6 h-6" />
          </div>
        </nav>
        <div className="mt-auto mb-4">
          <div className="w-10 h-10 bg-slate-700 border-2 border-slate-600"></div>
        </div>
      </aside>

      {/* Main Content Body */}
      <main className="flex-1 flex flex-col overflow-hidden">
        
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0 shadow-sm z-10">
          <div>
             <h1 className="text-[17px] font-semibold text-slate-800 tracking-tight">Dashboard monitoring opini publik</h1>
             <div className="flex items-center gap-2 mt-0.5">
               <span className="text-[11px] text-slate-500 uppercase tracking-wide">Pemkab Buton /</span>
               <div className="flex bg-slate-100 rounded-md p-0.5">
                 <button onClick={() => setMediaType('lokal')} className={`px-2 py-0.5 text-[10px] font-bold rounded ${mediaType === 'lokal' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>LOKAL</button>
                 <button onClick={() => setMediaType('nasional')} className={`px-2 py-0.5 text-[10px] font-bold rounded ${mediaType === 'nasional' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>NASIONAL</button>
               </div>
               <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold border ${data?.status === 'scraping' ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-emerald-50 text-emerald-600 border-emerald-100'}`}>● {data?.status === 'scraping' ? 'SYNCING' : 'LIVE RSS'}</span>
             </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRefresh}
              disabled={data?.status === 'scraping' || refreshing}
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 text-slate-600 rounded-md text-[13px] font-medium hover:bg-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw size={14} className={`${data?.status === 'scraping' || refreshing ? 'animate-spin' : ''}`} />
              {data?.status === 'scraping' ? 'Memindai...' : 'Refresh'}
            </button>
            <div className="h-5 w-px bg-slate-200 mx-1"></div>
            <button 
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-md text-[13px] font-medium hover:bg-slate-50 transition-colors shadow-sm"
            >
              <FileSpreadsheet size={14} className="text-emerald-600" />
              CSV
            </button>
            <button 
              onClick={handleExportPDF}
              className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-md text-[13px] font-medium hover:bg-slate-50 transition-colors shadow-sm"
            >
              <Download size={14} className="text-indigo-600" />
              PDF
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-auto p-4 md:p-6 bg-[#f8f9fa]">
          
          <div className="max-w-7xl mx-auto flex flex-col gap-4">
            
            {/* Scraping Banner */}
            {data?.status === 'scraping' && (
              <div className="bg-indigo-50 border border-indigo-200 text-indigo-700 px-4 py-3 rounded-xl flex items-center justify-between">
                <div className="flex items-center text-sm">
                  <RefreshCw className="animate-spin mr-3" size={16} />
                  <span className="font-semibold">Sedang Memindai {data.progress.total} RSS Feed Media {mediaType === 'lokal' ? 'Lokal' : 'Nasional'}...</span>
                </div>
                <div className="w-1/3 bg-indigo-200 rounded-full h-2 overflow-hidden shadow-inner">
                  <div className="bg-indigo-500 h-2 rounded-full transition-all duration-300" 
                    style={{ width: `${(data.progress.processed / data.progress.total) * 100}%` }}></div>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl flex items-center text-sm">
                <AlertCircle className="mr-3" size={16} />
                <span className="font-medium">Connection Error: {error}</span>
              </div>
            )}

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors">
                <div className="text-xs font-medium text-slate-500 mb-2">Total sebutan</div>
                <div className="text-2xl font-bold text-slate-800">{loading ? '-' : stats.total}</div>
                <div className="text-[11px] text-emerald-600 mt-1 font-medium select-none">Mencakup RSS feed {mediaType}</div>
              </div>
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors">
                <div className="text-xs font-medium text-slate-500 mb-2">Sentimen positif</div>
                <div className="text-2xl font-bold text-emerald-600">{loading ? '-' : stats.positif}</div>
                <div className="text-[11px] text-emerald-600 mt-1 font-medium select-none">
                  {stats.total > 0 ? ((stats.positif/stats.total)*100).toFixed(0) : 0}% dari total Opini
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors">
                <div className="text-xs font-medium text-slate-500 mb-2">Sentimen negatif</div>
                <div className="text-2xl font-bold text-rose-600">{loading ? '-' : stats.negatif}</div>
                <div className="text-[11px] text-rose-600 mt-1 font-medium select-none flex items-center gap-1">
                 Perlu perhatian mitigasi
                </div>
              </div>
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:border-slate-300 transition-colors">
                <div className="text-xs font-medium text-slate-500 mb-2">Sentimen netral</div>
                <div className="text-2xl font-bold text-slate-600">{loading ? '-' : stats.netral}</div>
                <div className="text-[11px] text-slate-500 mt-1 font-medium select-none text-opacity-80">
                  Data faktual informatif
                </div>
              </div>
            </div>

            {loading ? (
              <div className="flex justify-center items-center h-48 bg-white border border-slate-200 rounded-xl">
                 <RefreshCw className="animate-spin text-slate-400" size={24} />
              </div>
            ) : (
            <>
              {/* Row 2: Tren & Distribusi */}
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                                  {/* Tren Sparkline */}
                 <div className="lg:col-span-3 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-[13px] font-semibold text-slate-600 tracking-tight">Tren sebutan harian</h3>
                      <div className="flex gap-1.5 bg-slate-50 border border-slate-200 p-1 rounded-lg overflow-x-auto max-w-full">
                        <button onClick={() => setTrendPeriod(7)} className={`whitespace-nowrap px-2 py-1 text-[10px] font-bold rounded uppercase transition-colors ${trendPeriod === 7 ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>1M</button>
                        <button onClick={() => setTrendPeriod(30)} className={`whitespace-nowrap px-2 py-1 text-[10px] font-bold rounded uppercase transition-colors ${trendPeriod === 30 ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>1B</button>
                        <button onClick={() => setTrendPeriod(90)} className={`whitespace-nowrap px-2 py-1 text-[10px] font-bold rounded uppercase transition-colors ${trendPeriod === 90 ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>3B</button>
                        <button onClick={() => setTrendPeriod(180)} className={`whitespace-nowrap px-2 py-1 text-[10px] font-bold rounded uppercase transition-colors ${trendPeriod === 180 ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>6B</button>
                        <button onClick={() => setTrendPeriod(365)} className={`whitespace-nowrap px-2 py-1 text-[10px] font-bold rounded uppercase transition-colors ${trendPeriod === 365 ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>1T</button>
                        <div className="w-px bg-slate-300 mx-0.5 my-1"></div>
                        <button onClick={() => setTrendPeriod('2024')} className={`whitespace-nowrap px-2 py-1 text-[10px] font-bold rounded uppercase transition-colors ${trendPeriod === '2024' ? 'bg-indigo-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}>2024</button>
                      </div>
                    </div>
                    <div className="h-40 w-full mb-1">
                      <ResponsiveContainer width="100%" height="100%">
                         <BarChart data={trendData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                           <XAxis dataKey="date" hide />
                           <RechartsTooltip 
                             cursor={{ fill: '#f8fafc' }}
                             contentStyle={{ fontSize: '11px', borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                           />
                           <Bar dataKey="Positif" stackId="a" fill={SENTIMENT_COLORS.Positif} radius={[0, 0, 0, 0]} />
                           <Bar dataKey="Netral" stackId="a" fill={SENTIMENT_COLORS.Netral} radius={[0, 0, 0, 0]} />
                           <Bar dataKey="Negatif" stackId="a" fill={SENTIMENT_COLORS.Negatif} radius={[2, 2, 0, 0]} />
                         </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm" style={{backgroundColor: SENTIMENT_COLORS.Positif}}></div> Positif</div>
                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm" style={{backgroundColor: SENTIMENT_COLORS.Negatif}}></div> Negatif</div>
                      <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm" style={{backgroundColor: SENTIMENT_COLORS.Netral}}></div> Netral</div>
                    </div>
                 </div>

                 {/* Donut Chart */}
                 <div className="lg:col-span-2 bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col justify-between">
                    <h3 className="text-[13px] font-semibold text-slate-600 mb-2 tracking-tight">Distribusi sentimen</h3>
                    <div className="flex items-center gap-6 h-full pb-2">
                       <div className="h-32 w-32 shrink-0 relative">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie data={sentimentsForDonut} innerRadius={35} outerRadius={55} paddingAngle={2} dataKey="value" stroke="none">
                                 {sentimentsForDonut.map((s,i) => <Cell key={i} fill={SENTIMENT_COLORS[s.name as keyof typeof SENTIMENT_COLORS]} />)}
                              </Pie>
                              <RechartsTooltip contentStyle={{ fontSize: '11px', borderRadius: '6px', border: '1px solid #e2e8f0' }} />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute inset-0 flex flex-col items-center justify-center font-bold text-slate-800 text-lg">
                            {stats.total > 0 ? Math.round((stats.positif/stats.total)*100) : 0}%
                            <span className="text-[9px] text-slate-400 font-normal -mt-1 block">Positif</span>
                          </div>
                       </div>
                       <div className="flex flex-col gap-3 text-xs w-full">
                          <div className="flex items-center justify-between border-b mx-2 pb-1.5 border-slate-100">
                             <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor: SENTIMENT_COLORS.Positif}}></div><span className="text-slate-700">Positif</span></div>
                             <span className="font-semibold text-slate-800">{stats.positif}</span>
                          </div>
                          <div className="flex items-center justify-between border-b mx-2 pb-1.5 border-slate-100">
                             <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor: SENTIMENT_COLORS.Netral}}></div><span className="text-slate-700">Netral</span></div>
                             <span className="font-semibold text-slate-800">{stats.netral}</span>
                          </div>
                          <div className="flex items-center justify-between mx-2">
                             <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor: SENTIMENT_COLORS.Negatif}}></div><span className="text-slate-700">Negatif</span></div>
                             <span className="font-semibold text-slate-800">{stats.negatif}</span>
                          </div>
                       </div>
                    </div>
                 </div>
              </div>

              {/* Row 3: Isu & Berita (NewsTable) + Platform */}
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                 
                 <div className="lg:col-span-3 bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col min-h-[400px]">
                   <h3 className="text-[13px] font-semibold text-slate-600 mb-1 tracking-tight">Isu Paling Banyak Dibicarakan & Rekomendasi</h3>
                   <div className="text-[11px] text-slate-400 mb-4 border-b border-slate-100 pb-2">Analisis strategi berita didukung oleh Gemini AI (Generative)</div>
                   <div className="flex-1 -mx-4 h-full relative">
                     {/* Injecting Table Context via wrapper to force it flat */}
                     <div className="absolute inset-0 px-4 pb-2 [&>div]:h-full [&>div]:border-0 [&>div]:shadow-none [&>div]:rounded-none">
                       <NewsTable data={data?.data || []} />
                     </div>
                   </div>
                 </div>

                 <div className="lg:col-span-2 flex flex-col gap-4">
                   <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex-1">
                      <h3 className="text-[13px] font-semibold text-slate-600 mb-6 tracking-tight">Sebutan per media {mediaType}</h3>
                      <div className="flex flex-col gap-4">
                        {mediaData.map(p => {
                          const maxVal = Math.max(...mediaData.map(m=>m.val));
                          const percent = (p.val / maxVal) * 100;
                          return (
                            <div key={p.name} className="flex flex-col gap-1.5 group cursor-pointer">
                              <div className="flex justify-between text-[11px] font-medium text-slate-600">
                                <span className="truncate pr-2">{p.name}</span>
                                <span className="text-slate-400">{p.val} opini</span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-slate-800 group-hover:bg-indigo-500 transition-colors" style={{ width: `${percent}%` }}></div>
                              </div>
                            </div>
                          );
                        })}
                        {mediaData.length === 0 && <div className="text-xs text-slate-400 text-center py-4">Belum ada data media</div>}
                      </div>

                      {mediaData.length > 0 && (
                        <div className="mt-8 pt-4 border-t border-slate-100">
                           <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                             <p className="text-[11px] text-slate-500 leading-relaxed italic">Volume narasi tertinggi hari ini berada pada <span className="font-semibold text-slate-700">{mediaData[0]?.name}</span>.</p>
                           </div>
                        </div>
                      )}
                   </div>
                 </div>
              </div>

              {/* Row 4: Keywords & Eksekutif */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                 
                 <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
                    <h3 className="text-[13px] font-semibold text-slate-600 mb-5 tracking-tight">Sentimen per Kata Kunci</h3>
                    <div className="flex flex-col gap-4">
                      {keywordData.map(k => (
                        <div key={k.name}>
                          <div className="flex justify-between text-[11px] mb-1.5 font-medium border-b border-slate-50 pb-1">
                             <span className="text-slate-700 truncate max-w-[150px]">{k.name}</span>
                             <span className="text-slate-500">{k.count > 0 ? Math.round((k.Positif/k.count)*100) : 0}% positif</span>
                          </div>
                          <div className="flex h-1.5 rounded-full overflow-hidden gap-0.5">
                             <div style={{ flex: k.Positif, background: SENTIMENT_COLORS.Positif }} title={`Positif: ${k.Positif}`}></div>
                             <div style={{ flex: k.Netral, background: SENTIMENT_COLORS.Netral }} title={`Netral: ${k.Netral}`}></div>
                             <div style={{ flex: k.Negatif, background: SENTIMENT_COLORS.Negatif }} title={`Negatif: ${k.Negatif}`}></div>
                          </div>
                        </div>
                      ))}
                      {keywordData.length === 0 && <div className="text-[11px] text-slate-400">Belum ada metrik.</div>}
                    </div>
                 </div>

                 <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 relative overflow-hidden">
                    <h3 className="text-[13px] font-semibold text-slate-600 mb-4 tracking-tight">Kata kunci populer (Trending)</h3>
                    <div className="flex flex-wrap gap-2 relative z-10">
                       {keywordData.map((k, index) => (
                         <span key={k.name} style={{fontSize: `${Math.max(10, 15 - index)}px`}} className="px-2.5 py-1 bg-slate-50 text-slate-700 rounded-md border border-slate-200 font-medium hover:bg-slate-100 cursor-pointer transition-colors shadow-sm">{k.name}</span>
                       ))}
                       {keywordData.length === 0 && <div className="text-[11px] text-slate-400">Belum ada keywords terdeteksi.</div>}
                    </div>
                 </div>

                 <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 flex flex-col justify-between relative">
                    <div>
                      <h3 className="text-[13px] font-semibold text-slate-600 mb-3 tracking-tight">Ringkasan untuk pimpinan (AI)</h3>
                      <div className="text-[11px] text-slate-500 mb-2 font-mono">Insight Eksekutif: Data {new Date().toLocaleDateString('id-ID')}</div>
                    </div>
                    {stats.total > 0 ? (
                      <div className="text-[12px] text-indigo-900 leading-relaxed bg-indigo-50/70 p-4 rounded-xl border border-indigo-100 flex-1">
                         Total sebutan mencapai <strong>{stats.total} opini</strong> hari ini. Sentimen publik didominasi oleh persepsi konfirmasi fakta (Netral) dan kepuasan layanan (Positif). Namun, sentimen kritis berkembang pada pembahasan terkait <strong>{keywordData.filter(k => k.Negatif > 0).slice(0,3).map(k=>k.name).join(", ") || 'beberapa lini spesifik'}</strong>. 
                         <br/><br/>
                         Disarankan tim komunikasi publik segera mempublikasikan FAQ mitigasi serta update transparan pada akun dinas resmi terkait isu-isu yang berkembang.
                      </div>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">Data belum memadai untuk AI meringkas.</div>
                    )}
                 </div>

              </div>
            </>
            )}

            <div className="text-center py-6">
               <p className="text-[10px] text-slate-400">Ditenagai oleh integrasi RSS feed Media {mediaType === 'lokal' ? 'Lokal' : 'Nasional'} berserta LLM processing.</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
