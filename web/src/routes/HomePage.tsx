import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { loadBook } from '../features/content/loadBook';
import { Book } from '../features/content/types';
import { getPathSectionIds, loadPathsData, normalizePathId } from '../features/paths/loadPaths';
import { PathsFile } from '../features/paths/types';
import { useStore } from '../features/store/store';
import {
  formatNumber,
  formatChinesePartLabel,
  formatPercentage,
} from '../lib/format';
import { learnPath, pathsPath, progressPath, syllabusPath } from '../lib/paths';

export const HomePage: React.FC = () => {
  const { store } = useStore();
  const navigate = useNavigate();
  const [book, setBook] = useState<Book | null>(null);
  const [pathsData, setPathsData] = useState<PathsFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPageData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [bookData, pData] = await Promise.all([
        loadBook(),
        loadPathsData().catch(() => null),
      ]);
      setBook(bookData);
      setPathsData(pData);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPageData();
  }, []);

  const totalSections = useMemo(() => {
    if (!book) return 0;
    return book.chapters.reduce(
      (acc, c) => acc + (c.sectionCount || c.sections.length),
      0
    );
  }, [book]);

  const totalEquations = useMemo(() => {
    if (!book) return 0;
    return book.chapters.reduce(
      (acc, c) => acc + (c.stats?.displayEquations || 0),
      0
    );
  }, [book]);

  const readableChapters = useMemo(() => {
    return book?.chapters || [];
  }, [book]);

  const totalExercisesCount = useMemo(() => {
    return readableChapters.reduce((acc, c) => acc + (c.exerciseCount || 0), 0);
  }, [readableChapters]);

  // Determine continue card data
  const continueData = useMemo(() => {
    if (!book || !store.lastLocation) return null;
    const { chapterId, sectionId } = store.lastLocation;

    const chapter = book.chapters.find((c) => c.id === chapterId);
    if (!chapter) return null;

    const section = chapter.sections.find((s) => s.id === sectionId)
      ?? (sectionId === 'summary' || sectionId === 'exercises'
        ? { id: sectionId, anchor: sectionId, number: '', title: sectionId === 'summary' ? '本章小结' : '章末习题' }
        : null);
    if (!section) return null;

    let completed = 0;
    chapter.sections.forEach((s) => {
      const status = store.progress[s.id]?.status;
      if (status === 'done' || status === 'master') completed++;
    });

    return {
      chapter,
      section,
      completed,
      total: chapter.sections.length,
    };
  }, [book, store.lastLocation, store.progress]);

  const activePathId = normalizePathId(store.path.active);
  const selectedPath = useMemo(() => {
    if (!pathsData) return null;
    return pathsData.paths.find((p) => p.id === activePathId) || null;
  }, [pathsData, activePathId]);

  const nextPathSectionId = selectedPath && selectedPath.id !== 'free'
    ? getPathSectionIds(selectedPath).find(id => !['done', 'master'].includes(store.progress[id]?.status || ''))
    : undefined;
  const nextPathChapter = nextPathSectionId
    ? readableChapters.find(ch => ch.sections.some(section => section.id === nextPathSectionId))
    : undefined;
  const now = new Date().toISOString();
  const dueReviewsCount = Object.values(store.review).filter(
    review => review.dueAt <= now
  ).length;

  // Part map progress calculation
  const partProgressList = useMemo(() => {
    if (!book) return [];

    return book.parts.map((part) => {
      let partSectionsTotal = 0;
      let partSectionsCompleted = 0;

      part.chapterIds.forEach((chapId) => {
        const ch = book.chapters.find((c) => c.id === chapId);
        if (ch) {
          partSectionsTotal += ch.sections.length;
          ch.sections.forEach((s) => {
            const status = store.progress[s.id]?.status;
            if (status === 'done' || status === 'master') {
              partSectionsCompleted++;
            }
          });
        }
      });

      const pct =
        partSectionsTotal > 0
          ? Math.round((partSectionsCompleted / partSectionsTotal) * 100)
          : 0;

      return {
        part,
        percentage: pct,
      };
    });
  }, [book, store.progress]);

  if (loading) {
    return (
      <main className="home shell" id="main-content">
        <p className="page-loading" role="status">正在载入目录…</p>
      </main>
    );
  }

  if (error || !book) {
    return (
      <main className="home shell" id="main-content">
        <ErrorState
          message={error || '加载教材数据失败'}
          onRetry={fetchPageData}
          showReturnToSyllabus={false}
        />
      </main>
    );
  }

  return (
    <main className="home shell" id="main-content">
      <header className="study-cover">
        <div className="study-cover__copy">
          {continueData ? (
            <>
              <p className="study-cover__context">{continueData.chapter.label} · {continueData.chapter.title}</p>
              <h1>{continueData.section.number} {continueData.section.title}</h1>
              <p>上次读到这里。本章已完成 {continueData.completed} / {continueData.total} 节。</p>
              <div className="study-cover__actions">
                <Link className="btn btn--primary" to={learnPath(continueData.chapter.id, continueData.section.anchor || continueData.section.id)}>继续阅读</Link>
                {dueReviewsCount > 0 && <Link className="btn btn--secondary" to="/practice/wrong">复习 {dueReviewsCount} 道错题</Link>}
              </div>
            </>
          ) : (
            <>
              <h1>量化数学进阶教材</h1>
              <p>从向量投影到因子中性化，从概率模型到风险度量，循着推导理解量化研究中的数学。</p>
              <div className="study-cover__actions">
                <Link className="btn btn--primary" to={learnPath('c01')}>从第 1 章开始</Link>
                <Link className="btn btn--secondary" to={pathsPath()}>按目标选路径</Link>
                {dueReviewsCount > 0 && <Link className="btn btn--ghost" to="/practice/wrong">复习 {dueReviewsCount} 道错题</Link>}
              </div>
            </>
          )}
        </div>
        <figure className="projection-plate">
          <svg viewBox="0 0 350 172" role="img" aria-label="原向量从原点指向右上方，向下作垂线得到在子空间上的正交投影。">
            <path d="M22 140H328" stroke="var(--line-strong)" />
            <path d="M49 140L215 37" stroke="var(--ink)" strokeWidth="2" />
            <path d="m205 39 10-2-6 9" fill="none" stroke="var(--ink)" strokeWidth="2" />
            <path d="M215 38V140" stroke="var(--ink-muted)" strokeDasharray="4 5" />
            <path d="M205 140V130H215" fill="none" stroke="var(--ink-muted)" />
            <path d="M49 140H215m-8-4 8 4-8 4" fill="none" stroke="var(--accent)" strokeWidth="3" />
            <circle cx="49" cy="140" r="3" fill="var(--ink)" />
            <text x="41" y="160">O</text><text x="222" y="34">原向量</text>
            <text x="226" y="90">残差</text><text x="116" y="161" fill="var(--accent)">投影</text>
          </svg>
          <figcaption><Link to={learnPath('c05','c05-s3')}>5.3　正交补与投影定理</Link></figcaption>
        </figure>
      </header>
      {selectedPath && selectedPath.id !== 'free' && (
        <div className="study-cover__actions">
          <Link className="study-path-link" to={pathsPath(selectedPath.id)}>我的学习路径 · {selectedPath.title}</Link>
          {nextPathChapter && nextPathSectionId !== continueData?.section.id && (
            <Link className="study-path-link" to={learnPath(nextPathChapter.id, nextPathSectionId)}>学习路径中的下一节</Link>
          )}
        </div>
      )}
      <div className="study-index">
          <div className="masthead__facts">
            <span>{book.parts.length} 篇</span>
            <span>{book.chapters.length} 章</span>
            <span>{totalSections} 节</span>
            <span>{formatNumber(totalExercisesCount)} 道习题</span>
            <span>{formatNumber(totalEquations)} 条独立公式</span>
          </div>
          <form
            className="home-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const input = (e.currentTarget.elements.namedItem('homeSearch') as HTMLInputElement)?.value;
              navigate(input ? `/search?q=${encodeURIComponent(input.trim())}` : '/search');
            }}
          >
            <input
              name="homeSearch"
              type="search"
              placeholder="搜索定理、公式或概念，如 Cholesky、鞅、夏普比率"
              aria-label="搜索教材内容"
            />
            <Button type="submit" variant="primary" size="md">
              搜索
            </Button>
          </form>
      </div>

      {/* 4. Learning Paths */}
      <div className="section-head">
        <h2>学习路径</h2>
        <Link to={pathsPath()}>查看周计划</Link>
      </div>
      <div className="path-grid">
        {(pathsData?.paths || []).map((path) => {
          const isCurrent = path.id === activePathId;
          const sectionIds = getPathSectionIds(path);
          const completedCount =
            path.id === 'free'
              ? Object.values(store.progress).filter(
                  (p) => p.status === 'done' || p.status === 'master'
                ).length
              : sectionIds.filter((sid) => {
                  const s = store.progress[sid];
                  return s && (s.status === 'done' || s.status === 'master');
                }).length;
          const totalSecs = path.id === 'free' ? totalSections : path.totalSections;
          const pct =
            totalSecs > 0 ? Math.round((completedCount / totalSecs) * 100) : 0;
          const modeLabel = path.code === 'D' ? '自由阅读' : `路径 ${path.code}`;
          const targetHoursPerWeek =
            path.weeks > 0
              ? Math.round(path.totalEstimatedMinutes / 60 / path.weeks)
              : 0;

          return (
            <Link
              key={path.id}
              to={`/paths/${path.id}`}
              className={`path-card ${isCurrent ? 'path-card--active' : ''}`}
              aria-label={`查看学习路径：${path.title}`}
            >
              <div className="path-card__top">
                <span className="path-card__mode">{modeLabel}</span>
                {isCurrent && <span className="path-card__current">正在进行</span>}
              </div>
              <h3>{path.title}</h3>
              <p>{path.description}</p>
              <div className="path-card__meta">
                {path.id === 'free' ? (
                  <>
                    <span>不限时间</span>
                    <span>全书 {totalSecs} 节{pct > 0 ? ` · 已完成 ${pct}%` : ''}</span>
                  </>
                ) : (
                  <>
                    <span>
                      {path.weeks} 周 · 每周约 {targetHoursPerWeek} 小时
                    </span>
                    <span>
                      {path.totalSections} 节{pct > 0 ? ` · 已完成 ${pct}%` : ''}
                    </span>
                  </>
                )}
              </div>
            </Link>
          );
        })}
      </div>

      {/* 5. Full Book Map */}
      <div className="section-head">
        <h2>全书八篇</h2>
        <Link to={syllabusPath()}>完整目录</Link>
      </div>
      <div className="part-map">
        {partProgressList.map(({ part, percentage }) => (
          <Link
            key={part.id}
            to={`${syllabusPath()}#${part.id}`}
            className="part-row"
          >
            <span className="part-row__num">
              {formatChinesePartLabel(part.order)}
            </span>
            <span className="part-row__title">{part.title}</span>
            <span className="part-row__bar">
              <i style={{ width: `${percentage}%` }} />
            </span>
            <span className="part-row__pct">{formatPercentage(percentage)}</span>
          </Link>
        ))}
      </div>

      {/* 6. Data note */}
      <p className="home-note">
        不需要注册。进度、笔记和错题只存在这台设备的浏览器里，可在
        <Link to={progressPath()}>学习进度</Link>
        页导出备份，换设备时再导入。
      </p>
    </main>
  );
};
