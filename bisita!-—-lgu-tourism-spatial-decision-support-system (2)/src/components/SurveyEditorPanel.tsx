import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, Plus, Save, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import type { LguCity, SurveyQuestion } from '../types/bisita';

interface SurveyEditorPanelProps {
  city: LguCity;
  compact?: boolean;
  onSaved?: () => void;
}

export function SurveyEditorPanel({ city, compact = false, onSaved }: SurveyEditorPanelProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [requireAge, setRequireAge] = useState(false);
  const [requireNationality, setRequireNationality] = useState(true);
  const [enableGpsAutofill, setEnableGpsAutofill] = useState(true);
  const [questions, setQuestions] = useState<SurveyQuestion[]>([]);

  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<'text' | 'select'>('text');
  const [newOptions, setNewOptions] = useState('');
  const [newRequired, setNewRequired] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSavedMsg('');
    api
      .getSurveyConfig(city)
      .then((res) => {
        if (!active || !res.survey) return;
        setTitle(res.survey.title);
        setInstructions(res.survey.instructions || '');
        setRequireAge(Boolean(res.survey.require_age));
        setRequireNationality(Boolean(res.survey.require_nationality));
        setEnableGpsAutofill(Boolean(res.survey.enable_gps_autofill));
        setQuestions(Array.isArray(res.survey.questions) ? res.survey.questions : []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load survey settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [city]);

  function handleAddQuestion() {
    const clean = newLabel.trim();
    if (!clean) return;
    const opts =
      newType === 'select'
        ? newOptions
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const item: SurveyQuestion = {
      id: `q-${Date.now().toString(36)}`,
      label: clean,
      type: newType,
      options: opts && opts.length > 0 ? opts : newType === 'select' ? ['Option 1', 'Option 2'] : undefined,
      required: newRequired,
      enabled: true,
    };

    setQuestions((prev) => [...prev, item]);
    setNewLabel('');
    setNewOptions('');
    setNewRequired(false);
    setSavedMsg('');
  }

  function updateQuestion(id: string, patch: Partial<SurveyQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
    setSavedMsg('');
  }

  function removeQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    setSavedMsg('');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    if (!title.trim()) {
      setError('Survey title cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateSurveyConfig({
        lgu_city: city,
        title: title.trim(),
        instructions: instructions.trim(),
        require_age: requireAge,
        require_nationality: requireNationality,
        enable_gps_autofill: enableGpsAutofill,
        questions,
      });
      setQuestions(res.survey.questions || []);
      setSavedMsg(`Survey configuration saved for ${city} at ${new Date().toLocaleTimeString()}.`);
      if (onSaved) onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save survey configuration.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-white border border-[#D8CFC4] rounded-lg p-5 text-xs text-[#886139]">
        Loading {city} survey configuration...
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSave}
      className="bg-white border border-[#D8CFC4] rounded-lg p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5DDD3]">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#DF7736]" />
          <div>
            <h2 className="text-sm font-bold text-[#4C4335]">GIS Visitor Survey Editor — {city}</h2>
            <p className="text-[11px] text-[#886139]">
              Changes apply immediately to all QR surveys (/survey) under {city}.
            </p>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#DF7736] hover:bg-[#c86426] disabled:opacity-60 text-white text-xs font-semibold rounded-lg"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Survey'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
      )}
      {savedMsg && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Survey Header Settings */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-4`}>
        <div>
          <label className="block text-xs font-semibold text-[#4C4335] mb-1">Survey Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setSavedMsg('');
            }}
            className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg focus:outline-none focus:border-[#DF7736]"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4C4335] mb-1">Instructions for Tourists</label>
          <input
            type="text"
            value={instructions}
            onChange={(e) => {
              setInstructions(e.target.value);
              setSavedMsg('');
            }}
            className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg focus:outline-none focus:border-[#DF7736]"
          />
        </div>
      </div>

      {/* Field Toggles */}
      <div className="flex flex-wrap items-center gap-5 p-3 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3] text-xs">
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={enableGpsAutofill}
            onChange={(e) => setEnableGpsAutofill(e.target.checked)}
            className="accent-[#DF7736]"
          />
          <span className="font-medium text-[#4C4335]">Enable Phone GPS Location Auto-Fill</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={requireAge}
            onChange={(e) => setRequireAge(e.target.checked)}
            className="accent-[#DF7736]"
          />
          <span className="font-medium text-[#4C4335]">Require Age</span>
        </label>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={requireNationality}
            onChange={(e) => setRequireNationality(e.target.checked)}
            className="accent-[#DF7736]"
          />
          <span className="font-medium text-[#4C4335]">Require Nationality</span>
        </label>
      </div>

      {/* Existing Custom Questions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#886139]">
            Custom Survey Questions ({questions.length})
          </h3>
        </div>

        {questions.length === 0 ? (
          <div className="p-4 text-xs text-[#886139] border border-dashed border-[#D8CFC4] rounded-lg">
            No custom questions configured yet. Add one below.
          </div>
        ) : (
          <div className="space-y-2.5">
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className={`p-3 rounded-lg border space-y-2.5 ${
                  q.enabled ? 'bg-white border-[#D8CFC4]' : 'bg-[#FAF8F5] border-[#E5DDD3] opacity-75'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono text-[#886139] w-5">#{idx + 1}</span>
                  <input
                    type="text"
                    value={q.label}
                    onChange={(e) => updateQuestion(q.id, { label: e.target.value })}
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs font-medium border border-[#D8CFC4] rounded-md"
                  />
                  <select
                    value={q.type}
                    onChange={(e) =>
                      updateQuestion(q.id, {
                        type: e.target.value === 'select' ? 'select' : 'text',
                        options:
                          e.target.value === 'select' && (!q.options || q.options.length === 0)
                            ? ['Option 1', 'Option 2']
                            : q.options,
                      })
                    }
                    className="px-2.5 py-1.5 text-xs border border-[#D8CFC4] rounded-md bg-white"
                  >
                    <option value="text">Text Input</option>
                    <option value="select">Multiple Choice</option>
                  </select>
                </div>

                {q.type === 'select' && (
                  <div className="pl-7">
                    <label className="block text-[11px] text-[#886139] mb-1">
                      Dropdown Options (comma separated)
                    </label>
                    <input
                      type="text"
                      value={(q.options || []).join(', ')}
                      onChange={(e) =>
                        updateQuestion(q.id, {
                          options: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-[#D8CFC4] rounded-md"
                    />
                  </div>
                )}

                <div className="pl-7 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.enabled}
                        onChange={(e) => updateQuestion(q.id, { enabled: e.target.checked })}
                        className="accent-[#DF7736]"
                      />
                      <span>Visible on Survey</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={(e) => updateQuestion(q.id, { required: e.target.checked })}
                        className="accent-[#DF7736]"
                      />
                      <span>Required</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeQuestion(q.id)}
                    className="inline-flex items-center gap-1 text-red-700 hover:underline text-[11px] font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add New Custom Question */}
      <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3] space-y-3">
        <div className="text-xs font-bold text-[#4C4335]">Add New Survey Question</div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="e.g., How did you travel to this destination?"
            className="sm:col-span-6 px-3 py-2 text-xs bg-white border border-[#D8CFC4] rounded-lg"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value === 'select' ? 'select' : 'text')}
            className="sm:col-span-3 px-3 py-2 text-xs bg-white border border-[#D8CFC4] rounded-lg"
          >
            <option value="text">Text Answer</option>
            <option value="select">Multiple Choice</option>
          </select>
          <button
            type="button"
            onClick={handleAddQuestion}
            className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#4C4335] hover:bg-[#383126] text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Question</span>
          </button>
        </div>

        {newType === 'select' && (
          <input
            type="text"
            value={newOptions}
            onChange={(e) => setNewOptions(e.target.value)}
            placeholder="Options separated by commas (e.g., Public Jeepney, Private Car, Tour Van)"
            className="w-full px-3 py-2 text-xs bg-white border border-[#D8CFC4] rounded-lg"
          />
        )}

        <label className="inline-flex items-center gap-2 text-xs text-[#4C4335] cursor-pointer">
          <input
            type="checkbox"
            checked={newRequired}
            onChange={(e) => setNewRequired(e.target.checked)}
            className="accent-[#DF7736]"
          />
          <span>Mark new question as required</span>
        </label>
      </div>
    </form>
  );
}
