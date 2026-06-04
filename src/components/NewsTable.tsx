import { useState, useMemo } from 'react';
import { NewsArticle } from '../types';
import { ExternalLink, Search, Filter } from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';

interface NewsTableProps {
  data: NewsArticle[];
}

export default function NewsTable({ data }: NewsTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState<string>('All');

  const filteredData = useMemo(() => {
    return data.filter((article) => {
      const matchSearch = article.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          article.source.toLowerCase().includes(searchTerm.toLowerCase());
      const matchSentiment = sentimentFilter === 'All' || article.sentiment === sentimentFilter;
      return matchSearch && matchSentiment;
    }).sort((a, b) => {
      // Trying to sort by date, fallback to standard sort if invalid
      try {
        const dateA = new Date(a.date).getTime();
        const dateB = new Date(b.date).getTime();
        if (!isNaN(dateA) && !isNaN(dateB)) return dateB - dateA;
      } catch (e) {}
      return 0;
    });
  }, [data, searchTerm, sentimentFilter]);

  const formatDate = (dateStr: string) => {
    try {
      const d = parseISO(dateStr);
      if (isValid(d)) return format(d, 'dd MMM yyyy, HH:mm');
      
      const d2 = new Date(dateStr);
      if (!isNaN(d2.getTime())) return format(d2, 'dd MMM yyyy, HH:mm');
    } catch(e) {}
    return dateStr;
  };

  return (
    <div className="overflow-hidden flex flex-col h-full bg-white">
      
      {/* Controls Header */}
      <div className="pb-3 flex flex-col gap-3 justify-between items-start border-b border-slate-100 mb-3">
        
        <div className="flex flex-col sm:flex-row gap-3 w-full justify-between">
          {/* Search */}
          <div className="relative w-full sm:w-80 text-slate-500 focus-within:text-indigo-500">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none">
              <Search size={14} />
            </div>
            <input
              type="text"
              placeholder="Cari judul atau media..."
              className="block w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-md leading-5 bg-slate-50 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 sm:text-xs transition-colors"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Filter */}
          <div className="flex items-center space-x-2 w-full sm:w-auto">
            <Filter size={14} className="text-slate-400" />
            <select
              value={sentimentFilter}
              onChange={(e) => setSentimentFilter(e.target.value)}
              className="block w-full sm:w-auto pl-2 pr-8 py-1.5 text-[11px] font-medium border-slate-200 border bg-slate-50 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 rounded-md text-slate-600 uppercase"
            >
              <option value="All">Semua Sentimen</option>
              <option value="Positif">Positif</option>
              <option value="Negatif">Negatif</option>
              <option value="Netral">Netral</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-y-auto flex-1 pb-4">
        <table className="min-w-full divide-y divide-slate-100 text-left">
          <thead className="bg-white sticky top-0 z-10 hidden sm:table-header-group">
            <tr>
              <th scope="col" className="pb-2 text-left text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-white">
                Tanggal & Media
              </th>
              <th scope="col" className="pb-2 text-left text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-white">
                Berita & Analisis AI
              </th>
              <th scope="col" className="pb-2 text-left text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-white w-24">
                Sentimen
              </th>
              <th scope="col" className="relative pb-2 bg-white w-10">
                <span className="sr-only">Link</span>
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-100">
            {filteredData.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-12 text-center text-[12px] text-slate-400 italic">
                  Tidak ada data berita yang ditemukan.
                </td>
              </tr>
            ) : (
              filteredData.map((article, idx) => (
                <tr key={idx} className="hover:bg-slate-50 transition-colors duration-150 group">
                  <td className="py-4 pr-4 whitespace-nowrap align-top hidden sm:table-cell">
                    <div className="text-[12px] font-semibold text-slate-800">{article.source}</div>
                    <div className="text-slate-400 text-[10px] mt-0.5">{formatDate(article.date)}</div>
                  </td>
                  <td className="py-4 pr-4 align-top w-full">
                    {/* Mobile Header (Hidden on SM+) */}
                    <div className="sm:hidden flex items-center justify-between mb-2">
                      <div>
                        <div className="text-[12px] font-semibold text-slate-800">{article.source}</div>
                        <div className="text-slate-400 text-[10px]">{formatDate(article.date)}</div>
                      </div>
                      <span className={`px-2 py-0.5 inline-flex text-[9px] uppercase font-bold rounded 
                        ${article.sentiment === 'Positif' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : ''}
                        ${article.sentiment === 'Negatif' ? 'bg-rose-50 text-rose-700 border border-rose-100' : ''}
                        ${article.sentiment === 'Netral' ? 'bg-slate-50 text-slate-600 border border-slate-200' : ''}
                      `}>
                        {article.sentiment}
                      </span>
                    </div>

                    <div className="font-medium text-slate-800 text-[13px] leading-snug line-clamp-2 md:line-clamp-none">{article.title}</div>
                    <div className="text-slate-400 text-[11px] mt-1 line-clamp-2">{article.content}</div>
                    
                    {article.strategy && (
                      <div className="mt-2.5 p-2 bg-indigo-50/50 rounded-md border border-indigo-100/50">
                        <p className="text-[10px] font-semibold text-indigo-700 mb-0.5 uppercase tracking-wide">Rekomendasi Komunikasi :</p>
                        <p className="text-[11px] text-indigo-800/80 leading-relaxed">"{article.strategy}"</p>
                      </div>
                    )}
                  </td>
                  <td className="py-4 pr-4 align-top hidden sm:table-cell">
                    <span className={`px-2 py-1 inline-flex text-[9px] uppercase font-bold rounded border ${article.sentiment === 'Positif' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : ''} ${article.sentiment === 'Negatif' ? 'bg-rose-50 text-rose-700 border-rose-100' : ''} ${article.sentiment === 'Netral' ? 'bg-slate-50 text-slate-600 border-slate-200' : ''}`}>
                      {article.sentiment}
                    </span>
                  </td>
                  <td className="py-4 align-top text-right w-10">
                    <a 
                      href={article.link} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-slate-400 hover:text-indigo-600 inline-flex items-center"
                      title="Buka Artikel"
                    >
                      <ExternalLink size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="pt-3 pb-1 flex items-center justify-between border-t border-slate-100 mt-auto">
        <p className="text-[11px] text-slate-500 font-medium tracking-wide">
          Memuat <span className="font-bold text-slate-800">{filteredData.length}</span> baris berita
        </p>
      </div>
    </div>
  );
}
