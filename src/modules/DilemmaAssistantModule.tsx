import React, { useState } from 'react';
import {
  RotateCcw,
  CheckCircle2,
  Scale,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import dilemmaData from '../data/dilemmaTrees.json';
import type { FormTemplateId } from '../types/models';
import { useI18n } from '../i18n/I18nContext';

interface DilemmaOption {
  label_en: string;
  label_hi: string;
  nextNodeId: string;
}

interface QuestionNode {
  type: 'question';
  prompt_en: string;
  prompt_hi: string;
  options: DilemmaOption[];
}

interface TerminalNode {
  type: 'terminal';
  headline_en: string;
  headline_hi: string;
  provision_en: string;
  provision_hi: string;
  steps_en: string[];
  steps_hi: string[];
  recommendedTemplateId: FormTemplateId;
}

type DilemmaNode = QuestionNode | TerminalNode;

interface DilemmaTree {
  id: string;
  title_en: string;
  title_hi: string;
  category_en: string;
  category_hi: string;
  startNodeId: string;
  nodes: Record<string, DilemmaNode>;
}

const TREES = dilemmaData.trees as unknown as DilemmaTree[];

interface DilemmaAssistantModuleProps {
  onBridgeToFormStudio: (
    templateId: FormTemplateId,
    sourceLabel: string,
    sourceEl?: HTMLElement | null,
  ) => void;
}

export const DilemmaAssistantModule: React.FC<DilemmaAssistantModuleProps> = ({
  onBridgeToFormStudio,
}) => {
  const { lang, t } = useI18n();
  const [selectedTreeId, setSelectedTreeId] = useState<string>(TREES[0].id);
  const [history, setHistory] = useState<string[]>([TREES[0].startNodeId]);

  const activeTree = TREES.find((tr) => tr.id === selectedTreeId) ?? TREES[0];
  const currentNodeId = history[history.length - 1] ?? activeTree.startNodeId;
  const currentNode = activeTree.nodes[currentNodeId];

  const handleSelectTree = (tree: DilemmaTree) => {
    setSelectedTreeId(tree.id);
    setHistory([tree.startNodeId]);
  };

  const handleChooseOption = (nextNodeId: string) => {
    setHistory((prev) => [...prev, nextNodeId]);
  };

  const handleBack = () => {
    setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const handleRestart = () => {
    setHistory([activeTree.startNodeId]);
  };

  const handleJumpToStep = (index: number) => {
    setHistory((prev) => prev.slice(0, index + 1));
  };

  const cleanCategory = (raw: string) => raw.replace(/\s*•\s*/g, ' / ');

  const breadcrumbs = history.map((nodeId, idx) => {
    if (idx === 0) {
      return {
        index: 0,
        label: lang === 'hi' ? activeTree.title_hi : activeTree.title_en,
      };
    }
    const prevNode = activeTree.nodes[history[idx - 1]];
    if (prevNode && prevNode.type === 'question') {
      const chosen = prevNode.options.find((opt) => opt.nextNodeId === nodeId);
      if (chosen) {
        return {
          index: idx,
          label: lang === 'hi' ? chosen.label_hi : chosen.label_en,
        };
      }
    }
    const targetNode = activeTree.nodes[nodeId];
    return {
      index: idx,
      label:
        targetNode?.type === 'terminal'
          ? lang === 'hi'
            ? targetNode.headline_hi
            : targetNode.headline_en
          : lang === 'hi'
            ? 'अगला चरण'
            : 'Next Step',
    };
  });

  return (
    <div className="space-y-5">
      <div className="border-b border-[#E4E4DF] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[#141413]">
          {t('dilemma.title')}
        </h1>
        <p className="mt-0.5 text-sm text-[#575752]">{t('dilemma.subtitle')}</p>
      </div>

      {/* Two-Pane Editorial Axis */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Procedural Index List */}
        <div className="lg:col-span-4">
          <div className="mb-2 text-xs font-semibold text-[#575752]">
            {t('dilemma.selectScenario')}
          </div>
          <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
            {TREES.map((tree) => {
              const isSelected = tree.id === activeTree.id;
              return (
                <button
                  key={tree.id}
                  type="button"
                  onClick={() => handleSelectTree(tree)}
                  className={`w-full px-3.5 py-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#F7F7F5] text-[#141413] shadow-[inset_2px_0_0_#141413] font-semibold'
                      : 'bg-white text-[#141413] hover:bg-[#F7F7F5]'
                  }`}
                >
                  <div
                    className={`text-sm leading-snug ${
                      isSelected ? 'font-semibold' : 'font-medium'
                    } ${lang === 'hi' ? 'lang-hi' : ''}`}
                  >
                    {lang === 'hi' ? tree.title_hi : tree.title_en}
                  </div>
                  <div className="mt-1 text-[11px] font-normal text-[#6E6E68]">
                    {cleanCategory(lang === 'hi' ? tree.category_hi : tree.category_en)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Deterministic Procedural Reference Panel */}
        <div className="lg:col-span-8 lg:border-l lg:border-[#E4E4DF] lg:pl-8">
          <div className="bg-white">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4DF] pb-4">
              <div>
                <h2 className={`text-base font-semibold text-[#141413] ${lang === 'hi' ? 'lang-hi' : ''}`}>
                  {lang === 'hi' ? activeTree.title_hi : activeTree.title_en}
                </h2>
                <div className="mt-0.5 text-xs text-[#6E6E68]">
                  {cleanCategory(lang === 'hi' ? activeTree.category_hi : activeTree.category_en)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {history.length > 1 && (
                  <button
                    type="button"
                    onClick={handleBack}
                    className="h-8 rounded border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#575752] hover:border-[#141413] hover:text-[#141413] transition-colors"
                  >
                    {t('dilemma.back')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-[#D1D1CA] bg-white px-3 text-xs font-medium text-[#575752] hover:border-[#141413] hover:text-[#141413] transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('dilemma.restart')}</span>
                </button>
              </div>
            </div>

            {/* Clickable Decision Path Breadcrumb */}
            <nav
              aria-label="Decision path"
              className="mb-4 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[#6E6E68]"
            >
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.index}-${idx}`}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-[#D1D1CA]">
                        /
                      </span>
                    )}
                    {isLast ? (
                      <span
                        aria-current="step"
                        className={`font-medium text-[#141413] ${lang === 'hi' ? 'lang-hi' : ''}`}
                      >
                        {crumb.label}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleJumpToStep(crumb.index)}
                        className={`text-left text-[#6E6E68] hover:text-[#141413] hover:underline transition-colors ${
                          lang === 'hi' ? 'lang-hi' : ''
                        }`}
                      >
                        {crumb.label}
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            {currentNode && currentNode.type === 'question' && (
              <div className="space-y-4">
                <p
                  className={`text-lg font-semibold tracking-tight text-[#141413] ${
                    lang === 'hi' ? 'lang-hi' : ''
                  }`}
                >
                  {lang === 'hi' ? currentNode.prompt_hi : currentNode.prompt_en}
                </p>
                <div className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
                  {currentNode.options.map((opt) => (
                    <button
                      key={opt.nextNodeId}
                      type="button"
                      onClick={() => handleChooseOption(opt.nextNodeId)}
                      className="flex w-full items-center justify-between gap-4 bg-white px-4 py-4 text-left hover:bg-[#F7F7F5] hover:shadow-[inset_2px_0_0_#222220] transition-colors"
                    >
                      <span className={`text-sm font-medium text-[#141413] ${lang === 'hi' ? 'lang-hi' : ''}`}>
                        {lang === 'hi' ? opt.label_hi : opt.label_en}
                      </span>
                      <span className="shrink-0 text-xs font-medium text-[#575752]">
                        {lang === 'hi' ? 'चुनें' : 'Select'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {currentNode && currentNode.type === 'terminal' && (
              <div className="space-y-5">
                <div className="flex items-start gap-2.5 border-b border-[#E4E4DF] pb-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#166534]" />
                  <h3 className={`text-lg font-semibold tracking-tight text-[#141413] ${lang === 'hi' ? 'lang-hi' : ''}`}>
                    {lang === 'hi' ? currentNode.headline_hi : currentNode.headline_en}
                  </h3>
                </div>

                {/* Relevant Statutory Provision */}
                <div className="rounded border border-[#E4E4DF] bg-[#F7F7F5] p-4">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#575752]">
                    <Scale className="h-3.5 w-3.5 text-[#222220]" />
                    <span>{t('dilemma.provisionHeading')}</span>
                  </div>
                  <p className={`text-sm font-medium text-[#141413] ${lang === 'hi' ? 'lang-hi' : ''}`}>
                    {lang === 'hi' ? currentNode.provision_hi : currentNode.provision_en}
                  </p>
                </div>

                {/* Verified Procedural Steps */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#575752]">
                    {t('dilemma.stepsHeading')}
                  </div>
                  <ol className="divide-y divide-[#E4E4DF] border-y border-[#E4E4DF]">
                    {(lang === 'hi' ? currentNode.steps_hi : currentNode.steps_en).map(
                      (step, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-3 py-3 text-sm text-[#141413]"
                        >
                          <span className="mt-0.5 font-sans text-xs font-semibold text-[#6E6E68] tabular-nums-strict">
                            {idx + 1}.
                          </span>
                          <span className={`leading-relaxed ${lang === 'hi' ? 'lang-hi' : ''}`}>
                            {step}
                          </span>
                        </li>
                      ),
                    )}
                  </ol>
                </div>

                {/* Action Bridge -> Form Studio (triggers fly-to-target animation) */}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={(e) =>
                      onBridgeToFormStudio(
                        currentNode.recommendedTemplateId,
                        lang === 'hi' ? activeTree.title_hi : activeTree.title_en,
                        e.currentTarget,
                      )
                    }
                    className="inline-flex h-9 items-center gap-2 rounded bg-[#222220] px-3.5 text-[13px] font-medium text-white hover:bg-[#141413] transition-colors"
                  >
                    <FileText className="h-4 w-4" />
                    <span>{t('dilemma.openInStudio')}</span>
                  </button>
                </div>

                {/* Restrained Mandatory Disclaimer */}
                <div className="flex items-start gap-2.5 border-t border-[#E4E4DF] pt-4 text-xs text-[#6E6E68]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]" />
                  <div>
                    <div className="font-semibold text-[#991B1B]">{t('dilemma.disclaimerTitle')}</div>
                    <p className={`mt-0.5 leading-relaxed ${lang === 'hi' ? 'lang-hi' : ''}`}>
                      {t('dilemma.disclaimerText')}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
