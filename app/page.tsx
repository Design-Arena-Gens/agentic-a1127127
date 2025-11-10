/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type MetaSummary = {
  url: string;
  title: string;
  description: string;
  primaryHeadings: string[];
  buttons: string[];
  navigation: string[];
  listHighlights: string[];
  formCount: number;
  contactPoints: string[];
  media: {
    images: number;
    videos: number;
  };
};

type PromptResponse = {
  prompt: string;
  meta: MetaSummary;
};

const DEFAULT_URL = "https://preview--path-to-riches-plan.lovable.app/";

export default function Home() {
  const [url, setUrl] = useState(DEFAULT_URL);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PromptResponse | null>(null);

  const analyzeSite = useCallback(
    async (targetUrl: string) => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ url: targetUrl })
        });

        if (!response.ok) {
          const data = (await response.json()) as { error?: string };
          throw new Error(data.error || `Request failed with ${response.status}`);
        }

        const data = (await response.json()) as PromptResponse;
        setResult(data);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unexpected error";
        setError(message);
        setResult(null);
      } finally {
        setLoading(false);
      }
    },
    [setLoading, setResult, setError]
  );

  useEffect(() => {
    analyzeSite(DEFAULT_URL).catch(() => {
      setError("Unable to auto-load the reference site. Try again manually.");
    });
  }, [analyzeSite]);

  const metaCards = useMemo(() => {
    if (!result) return [];
    const { meta } = result;

    return [
      {
        label: "Site Title",
        value: meta.title || "Not detected"
      },
      {
        label: "Meta Description",
        value: meta.description || "Not provided"
      },
      {
        label: "Detected Sections",
        value: meta.primaryHeadings.length.toString()
      },
      {
        label: "CTA Buttons",
        value: meta.buttons.length.toString()
      },
      {
        label: "Forms",
        value: meta.formCount.toString()
      },
      {
        label: "Media",
        value: `${meta.media.images} images / ${meta.media.videos} videos`
      }
    ];
  }, [result]);

  return (
    <main>
      <h1>Website Prompt Synthesizer</h1>
      <p className="lead">
        Drop in any public marketing site to reverse-engineer a single, exhaustive
        creative prompt that captures every section, call-to-action, and experience
        cue A through Z.
      </p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void analyzeSite(url.trim());
        }}
      >
        <label htmlFor="url">
          Target Website URL
          <input
            type="url"
            id="url"
            name="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://example.com"
            required
            pattern="https://.*"
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? "Analyzing..." : "Generate Master Prompt"}
        </button>
      </form>

      {error && (
        <div className="prompt-preview" style={{ color: "#f87171" }}>
          <h2>Something went wrong</h2>
          <p>{error}</p>
        </div>
      )}

      {result && (
        <section className="prompt-preview">
          <h2>All-in-One Prompt</h2>
          <textarea value={result.prompt} readOnly />

          <div className="meta-grid">
            {metaCards.map((card) => (
              <div className="meta-card" key={card.label}>
                <span>{card.label}</span>
                <strong>{card.value}</strong>
              </div>
            ))}
          </div>

          {result.meta.primaryHeadings.length > 0 && (
            <div className="meta-card" style={{ marginTop: "1.25rem" }}>
              <span>Primary Sections</span>
              <strong>{result.meta.primaryHeadings.join(" • ")}</strong>
            </div>
          )}

          {result.meta.buttons.length > 0 && (
            <div className="meta-card">
              <span>CTA & Button Labels</span>
              <strong>{result.meta.buttons.join(" • ")}</strong>
            </div>
          )}

          {result.meta.navigation.length > 0 && (
            <div className="meta-card">
              <span>Navigation Items</span>
              <strong>{result.meta.navigation.join(" • ")}</strong>
            </div>
          )}

          {result.meta.listHighlights.length > 0 && (
            <div className="meta-card">
              <span>Highlights & Feature Bullets</span>
              <strong>{result.meta.listHighlights.join(" • ")}</strong>
            </div>
          )}

          {result.meta.contactPoints.length > 0 && (
            <div className="meta-card">
              <span>Contact Touchpoints</span>
              <strong>{result.meta.contactPoints.join(" • ")}</strong>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
