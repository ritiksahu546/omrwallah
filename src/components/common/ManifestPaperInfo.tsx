import React from 'react';
import { listManifestPapers, ManifestPaperEntry } from '../../utils/manifestPaper';
import { getRequiredPassPlanClient } from '../../utils/testPassAccess';

/**
 * Prerendered paper page ke liye real, manifest-based jaankari.
 * Catalog load hone se pehle (aur search crawler ko) sirf lock message ki
 * jagah paper ke facts, kya-kya milega, aur same exam ke related papers
 * ke crawlable links dikhte hain. Jo fact manifest me nahi hai, wo
 * dikhaya hi nahi jata — koi invented number nahi.
 */
export const ManifestPaperInfo: React.FC<{
  paper: ManifestPaperEntry;
  modeLabel: string;
}> = ({ paper, modeLabel }) => {
  const related = listManifestPapers(paper.kind, paper.examSlug, paper.slug, 8);
  const hubPath = `/${paper.kind === 'mock' ? 'mock-tests' : paper.kind}/${paper.examSlug}`;
  const examName = paper.examName || paper.examSlug.toUpperCase();
  const requiredPassPlan = getRequiredPassPlanClient({ examSlug: paper.examSlug });
  const passAccessLabel =
    requiredPassPlan === 'teaching'
      ? 'Test Pass — Teaching Pass ₹149 / 6 months (All Govt Pass ₹299 me bhi shamil)'
      : 'Test Pass — All Govt Pass ₹299 / 6 months';
  const facts: Array<[string, string]> = [
    ['Exam', examName],
    ...(paper.year ? [['Year', String(paper.year)] as [string, string]] : []),
    ...(paper.totalQuestions
      ? [['Total Questions', String(paper.totalQuestions)] as [string, string]]
      : []),
    ...(paper.durationMinutes
      ? [['Duration', `${paper.durationMinutes} minutes`] as [string, string]]
      : []),
    ...(paper.language ? [['Language', paper.language] as [string, string]] : []),
    ['Practice Mode', modeLabel],
    [
      'Access',
      paper.isFreeDemo
        ? 'Free demo — free registration ke baad, bina payment'
        : passAccessLabel,
    ],
  ];

  return (
    <div className="mt-6 text-left">
      <h2 className="text-base font-extrabold text-slate-900">Paper Details</h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {facts.map(([label, value]) => (
          <React.Fragment key={label}>
            <dt className="font-semibold text-slate-500">{label}</dt>
            <dd className="text-slate-800">{value}</dd>
          </React.Fragment>
        ))}
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-slate-600">
        Is paper ko OMRWallah par {modeLabel} ke saath practice kiya ja sakta hai — question
        paper PDF, Digital OMR bubble sheet aur CBT mode ke saath, timer aur instant scorecard
        ke saath. Practice ke baad answer key ke saath question-by-question review milta hai,
        taaki aap apni galtiyan aur score dono saaf dekh saken. Jin exams ke papers live hain,
        unme 1 demo paper free registration ke baad bina payment ke uplabdh hai; baaki live
        papers Test Pass se khulte hain.
      </p>
      {related.length > 0 && (
        <>
          <h2 className="mt-6 text-base font-extrabold text-slate-900">
            {examName} ke aur papers
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {related.map((entry) => (
              <li key={entry.path}>
                <a href={entry.path} className="text-indigo-700 hover:underline">
                  {entry.title}
                  {entry.isFreeDemo ? ' (Free Demo)' : ''}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">
            <a href={hubPath} className="font-semibold text-indigo-700 hover:underline">
              {examName} ke saare papers dekhein
            </a>
          </p>
        </>
      )}
    </div>
  );
};
