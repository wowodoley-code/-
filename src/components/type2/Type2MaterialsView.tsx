import React, { useState, useMemo } from 'react';
import { Type2EducationalArticle } from '../../types';
import { TYPE2_EDUCATIONAL_ARTICLES } from '../../data/type2EducationalData';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  BookOpen, 
  Search, 
  ChevronDown, 
  ChevronUp, 
  Sparkles, 
  Info,
  CheckCircle,
  HelpCircle,
  ShieldCheck
} from 'lucide-react';

interface Type2MaterialsViewProps {
  isLight?: boolean;
}

export const Type2MaterialsView: React.FC<Type2MaterialsViewProps> = ({ isLight = false }) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedArticleId, setExpandedArticleId] = useState<string | null>(TYPE2_EDUCATIONAL_ARTICLES[0].id);

  const categories = useMemo(() => {
    return [
      { id: 'all', nameRu: 'Все темы (10)', nameEn: 'All Topics (10)' },
      { id: 'basics', nameRu: 'Основы диабета 2 типа', nameEn: 'Basics' },
      { id: 'nutrition', nameRu: 'Питание и ХЕ', nameEn: 'Nutrition & XE' },
      { id: 'lifestyle', nameRu: 'Движение и образ жизни', nameEn: 'Lifestyle' },
      { id: 'health', nameRu: 'Здоровье и профилактика', nameEn: 'Health & Prevention' },
    ];
  }, []);

  const filteredArticles = useMemo(() => {
    return TYPE2_EDUCATIONAL_ARTICLES.filter((article) => {
      const matchesCat = selectedCategory === 'all' || article.category === selectedCategory;
      const title = isRu ? article.titleRu : article.titleEn;
      const summary = isRu ? article.summaryRu : article.summaryEn;
      const content = isRu ? article.contentRu : article.contentEn;
      const query = searchQuery.toLowerCase().trim();

      const matchesSearch =
        !query ||
        title.toLowerCase().includes(query) ||
        summary.toLowerCase().includes(query) ||
        content.toLowerCase().includes(query);

      return matchesCat && matchesSearch;
    });
  }, [selectedCategory, searchQuery, isRu]);

  const toggleExpand = (id: string) => {
    setExpandedArticleId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-teal-500/15 via-emerald-500/10 to-transparent border border-teal-500/20 space-y-1">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-2xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
            <BookOpen className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white">
            {isRu ? 'Полезные материалы и Школа диабета 2 типа' : 'Type 2 Diabetes Education & Guides'}
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {isRu
            ? '10 базовых тем с практическими рекомендациями по питанию, гликемическому индексу, физической активности и профилактике.'
            : '10 essential evidence-based guides on nutrition, glycemic index, exercise and health management.'}
        </p>
      </div>

      {/* Search & Category Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isRu ? 'Поиск по статьям (ХЕ, гликемический индекс, гипогликемия, ходьба...)' : 'Search guides...'}
            className="w-full pl-11 pr-4 py-3 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:border-teal-500 transition shadow-sm"
          />
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {categories.map((cat) => (
            <button
              type="button"
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-teal-500 text-slate-950 font-black shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-900/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
              }`}
            >
              {isRu ? cat.nameRu : cat.nameEn}
            </button>
          ))}
        </div>
      </div>

      {/* Articles List */}
      <div className="space-y-3">
        {filteredArticles.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
            {isRu ? 'Статьи по вашему запросу не найдены' : 'No articles match your query'}
          </div>
        ) : (
          filteredArticles.map((article, idx) => {
            const isExpanded = expandedArticleId === article.id;
            const title = isRu ? article.titleRu : article.titleEn;
            const summary = isRu ? article.summaryRu : article.summaryEn;
            const content = isRu ? article.contentRu : article.contentEn;

            return (
              <div
                key={article.id}
                className={`rounded-3xl border transition overflow-hidden ${
                  isExpanded
                    ? 'bg-white dark:bg-[#0c141d] border-teal-500/40 shadow-xl'
                    : 'bg-white dark:bg-[#0c141d] border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(article.id)}
                  className="w-full p-4 sm:p-5 flex items-start justify-between gap-4 text-left cursor-pointer"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 text-xs font-black flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                        {title}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pl-8">
                      {summary}
                    </p>
                  </div>

                  <div className="shrink-0 p-2 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-500">
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 sm:px-6 sm:pb-6 pt-2 border-t border-slate-100 dark:border-slate-800/60 space-y-4 animate-fade-in">
                    <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line space-y-2">
                      {content}
                    </div>

                    <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/20 flex items-start gap-2.5 text-xs text-teal-900 dark:text-teal-200">
                      <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                      <span>
                        {isRu
                          ? 'Материал проверен в соответствии с клиническими рекомендациями по ведению сахарного диабета 2 типа.'
                          : 'Educational material aligned with standard clinical guidelines for Type 2 diabetes management.'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Medical Disclaimer */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isRu ? 'Внимание:' : 'Disclaimer:'}{' '}
          </span>
          {isRu
            ? 'Статьи и справочные материалы носят исключительно образовательно-информационный характер и не заменяют очную консультацию врача.'
            : 'These educational articles are strictly for informational purposes and do not substitute medical advice.'}
        </div>
      </div>
    </div>
  );
};
