import { useEffect, useState } from "react";

const apiBase = import.meta.env.VITE_API_BASE_URL;
const field = "w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 text-sm text-slate-100";
const button = "rounded-lg border border-indigo-500/50 px-3 py-2 text-sm text-indigo-100 disabled:opacity-50";
const emptySource = () => ({ title: "", url: "", excerpt: "" });

async function requestPack(projectId, token, method, body, signal) {
  const response = await fetch(apiBase + "/projects/" + projectId + "/workspace/production-pack", {
    method,
    signal,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to open the production pack.");
  return data;
}

function PackResult({ pack, title, setText, save }) {
  const citations = (pack.citations || []).filter(({ id }) => pack.text.includes("[" + id + "]"));
  return (
    <article className="min-w-0 space-y-3 rounded-xl border border-slate-700 p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="text-xs text-slate-400">{pack.latencyMs ? (pack.latencyMs / 1000).toFixed(1) + " s · " : ""}{pack.model}</p>
      <textarea aria-label={title + " draft"} lang={pack.language} value={pack.text}
        onChange={(event) => setText(event.target.value)} maxLength={22000}
        className={field + " min-h-80 leading-relaxed"} />
      {pack.unverifiedMarkers?.length > 0 && (
        <p className="text-sm text-amber-300">Unverified references {pack.unverifiedMarkers.join(", ")}</p>
      )}
      {pack.mode === "grounded" && (
        <div className="space-y-2 text-sm">
          <p className="text-slate-400">Quotes are checked against your excerpts. Review whether each quote supports the claim, especially after editing.</p>
          {citations.length === 0 && <p>No checked citations in this draft.</p>}
          {citations.map(({ id, title: name, url, quote }) => (
            <div key={id} className="rounded-lg bg-slate-900 p-3">
              {url && /^https?:\/\//i.test(url)
                ? <a className="text-indigo-300 underline" href={url} target="_blank" rel="noreferrer">[{id}] {name}</a>
                : <p>[{id}] {name}</p>}
              <blockquote className="mt-1 text-slate-300">{quote}</blockquote>
            </div>
          ))}
        </div>
      )}
      {save && <button type="button" className={button} onClick={save}>Save to project</button>}
    </article>
  );
}

export default function ProductionPack({ projectId, token }) {
  const [brief, setBrief] = useState("");
  const [language, setLanguage] = useState("bn");
  const [sources, setSources] = useState(() => [emptySource()]);
  const [grounded, setGrounded] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    requestPack(projectId, token, "GET", undefined, controller.signal)
      .then(({ draft }) => {
        if (draft) {
          setGrounded(draft);
          setBrief(draft.brief || "");
          setLanguage(draft.language === "en" ? "en" : "bn");
        }
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [projectId, token]);

  function updateSource(index, name, value) {
    setSources((items) => items.map((source, position) =>
      position === index ? { ...source, [name]: value } : source));
  }

  async function generate(compare) {
    setRunning(true);
    setError("");
    setNotice("");
    setBaseline(null);
    const inputs = { brief, language };
    const evidence = sources.filter((source) => Object.values(source).some((value) => value.trim()));
    try {
      const pack = await requestPack(projectId, token, "POST", { ...inputs, mode: "grounded", sources: evidence });
      setGrounded(pack);
      if (compare) {
        const plain = await requestPack(projectId, token, "POST", { ...inputs, mode: "baseline" });
        setBaseline(plain);
      }
    } catch (reason) {
      setError(reason.message);
    } finally {
      setRunning(false);
    }
  }

  async function saveDraft() {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestPack(projectId, token, "PUT", { draft: grounded });
      setNotice("Draft saved to this project.");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="h-full overflow-auto bg-[#0a101c] p-4 text-slate-100 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <h2 className="text-2xl font-semibold">YouTube Production Pack</h2>
        <p className="text-sm text-slate-400">Create a hook, script, shot list, titles, and description from a brief and your sources.</p>
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          generate(event.nativeEvent.submitter?.value === "compare");
        }}>
          <fieldset disabled={loading || running} className="space-y-4 disabled:opacity-60">
            <label className="block space-y-1 text-sm">Output language
              <select className={field} value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="bn">বাংলা (Bengali)</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="block space-y-1 text-sm">Video brief
              <textarea className={field} value={brief} required maxLength={4000} rows={3}
                onChange={(event) => setBrief(event.target.value)} />
            </label>
            {sources.map((source, index) => (
              <fieldset key={index} className="space-y-2 rounded-lg border border-slate-700 p-3">
                <legend className="px-1 text-sm">Source {index + 1}</legend>
                <input aria-label={"Source " + (index + 1) + " title"} placeholder="Source title"
                  className={field} value={source.title} maxLength={200}
                  onChange={(event) => updateSource(index, "title", event.target.value)} />
                <input aria-label={"Source " + (index + 1) + " link"} placeholder="Source link (optional)"
                  className={field} type="url" value={source.url} maxLength={2000}
                  onChange={(event) => updateSource(index, "url", event.target.value)} />
                <textarea aria-label={"Source " + (index + 1) + " excerpt"} placeholder="Paste the relevant passage"
                  className={field} value={source.excerpt} maxLength={6000} rows={3}
                  onChange={(event) => updateSource(index, "excerpt", event.target.value)} />
                {sources.length > 1 && (
                  <button type="button" className={button}
                    onClick={() => setSources((items) => items.filter((_, position) => position !== index))}>
                    Remove source {index + 1}
                  </button>
                )}
              </fieldset>
            ))}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} disabled={sources.length === 6}
                onClick={() => setSources((items) => [...items, emptySource()])}>Add source</button>
              <button className={button + " bg-indigo-700"} type="submit">Generate with sources</button>
              <button className={button} type="submit" value="compare">Compare with prompt-only</button>
            </div>
          </fieldset>
        </form>
        {(running || saving || notice) && <p role="status">{running ? "Generating production pack…" : saving ? "Saving…" : notice}</p>}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        <div className={"grid gap-4 " + (baseline ? "xl:grid-cols-2" : "")}>
          {grounded && <PackResult title="Source-grounded" pack={grounded}
            setText={(value) => setGrounded((pack) => ({ ...pack, text: value }))}
            save={saveDraft} />}
          {baseline && <PackResult title="Prompt-only" pack={baseline}
            setText={(value) => setBaseline((pack) => ({ ...pack, text: value }))} />}
        </div>
      </div>
    </section>
  );
}
