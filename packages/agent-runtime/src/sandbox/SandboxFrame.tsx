import React, { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { isRecord, isValidSandboxMessage } from '@catnoted/shared';

export interface SandboxFrameProps {
  srcDoc: string;
  theme?: 'light' | 'dark';
  height?: string;
  autoResize?: boolean;
  state?: Record<string, any>;
  initialState?: Record<string, any>;
  widgetId?: string;
  className?: string;
  onStateChange?: (state: Record<string, any>) => void;
  onError?: (error: { message: string }) => void;
}

const THEME_CSS_VARS: Record<'light' | 'dark', Record<string, string>> = {
  light: {
    '--background': 'hsl(0 0% 100%)',
    '--foreground': 'hsl(240 5% 26%)',
    '--card': 'hsl(0 0% 100%)',
    '--card-foreground': 'hsl(240 5% 26%)',
    '--primary': 'hsl(240 5.9% 10%)',
    '--primary-foreground': 'hsl(0 0% 98%)',
    '--secondary': 'hsl(240 4.8% 95.9%)',
    '--secondary-foreground': 'hsl(240 5.9% 10%)',
    '--muted': 'hsl(240 4.8% 95.9%)',
    '--muted-foreground': 'hsl(240 3.8% 46.1%)',
    '--accent': 'hsl(240 5% 90%)',
    '--border': 'hsl(240 5.9% 90%)',
    '--destructive': 'hsl(343 100% 96%)',
    '--destructive-foreground': 'hsl(343 80% 30%)',
    '--success': 'hsl(142 71% 35%)',
    '--warning': 'hsl(38 92% 40%)',
    '--danger': 'hsl(346 77% 49%)',
    '--focus-ring': 'hsl(240 5.9% 10%)',
  },
  dark: {
    '--background': 'hsl(240 6% 10%)',
    '--foreground': 'hsl(240 5% 84%)',
    '--card': 'hsl(240 6% 12%)',
    '--card-foreground': 'hsl(240 5% 84%)',
    '--primary': 'hsl(0 0% 98%)',
    '--primary-foreground': 'hsl(240 5.9% 10%)',
    '--secondary': 'hsl(240 4% 16%)',
    '--secondary-foreground': 'hsl(0 0% 98%)',
    '--muted': 'hsl(240 4% 16%)',
    '--muted-foreground': 'hsl(240 5% 64.9%)',
    '--accent': 'hsl(240 5% 18%)',
    '--border': 'hsl(240 5% 15%)',
    '--destructive': 'hsl(343 40% 12%)',
    '--destructive-foreground': 'hsl(343 80% 75%)',
    '--success': 'hsl(142 69% 58%)',
    '--warning': 'hsl(38 92% 60%)',
    '--danger': 'hsl(346 84% 66%)',
    '--focus-ring': 'hsl(240 5% 84%)',
  },
};

function formatCssVars(theme: 'light' | 'dark'): string {
  const vars = THEME_CSS_VARS[theme];
  return Object.entries(vars)
    .map(([key, value]) => `${key}: ${value};`)
    .join('\n            ');
}

export const SandboxFrame: React.FC<SandboxFrameProps> = ({
  srcDoc,
  theme = 'dark',
  height,
  autoResize,
  state,
  initialState,
  widgetId,
  className,
  onStateChange,
  onError
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const onStateChangeRef = useRef(onStateChange);
  const onErrorRef = useRef(onError);
  const isAutoResize = autoResize ?? (!height || height === 'auto');
  const [measuredHeight, setMeasuredHeight] = useState<string | null>(null);

  const activeState = state ?? initialState;
  const activeStateRef = useRef<Record<string, any> | undefined>(activeState);
  activeStateRef.current = activeState;
  const hasLoadedRef = useRef(false);
  const prevSerializedStateRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
    onErrorRef.current = onError;
  }, [onStateChange, onError]);

  useEffect(() => {
    setMeasuredHeight(null);
  }, [srcDoc]);

  const combinedSrcDoc = useMemo(() => {
    const cssVarBlock = formatCssVars(theme);
    return `
    <!DOCTYPE html>
    <html class="${theme}">
      <head>
        <meta charset="UTF-8" />
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none';" />
        <script>
          window.__WIDGET_STATE__ = {};
          window.catnoted = {
            getState: function() {
              return window.__WIDGET_STATE__;
            },
            setState: function(nextState) {
              window.__WIDGET_STATE__ = nextState || {};
              window.parent.postMessage({
                type: 'state_change',
                payload: window.__WIDGET_STATE__
              }, '*');
            }
          };

          window.addEventListener('message', function(e) {
            if (e.source !== window.parent || !e.data || typeof e.data !== 'object') return;
            if (e.data.type === 'widget_init' || e.data.type === 'widget_update') {
              var next = (e.data.payload && typeof e.data.payload === 'object') ? e.data.payload : {};
              window.__WIDGET_STATE__ = next;
              if (typeof window.onWidgetState === 'function') {
                try {
                  window.onWidgetState(next, e.data.type);
                } catch (err) {
                  window.parent.postMessage({
                    type: 'sandbox_error',
                    payload: { message: err && err.message ? err.message : String(err) }
                  }, '*');
                }
              }
              try {
                window.dispatchEvent(new CustomEvent(e.data.type, { detail: next }));
                window.dispatchEvent(new CustomEvent('widget_state', { detail: next }));
              } catch (err) {}
            }
          });

          window.addEventListener('error', function(e) {
            window.parent.postMessage({
              type: 'sandbox_error',
              payload: { message: e.message || 'Unknown runtime error' }
            }, '*');
          });
          window.addEventListener('unhandledrejection', function(e) {
            window.parent.postMessage({
              type: 'sandbox_error',
              payload: { message: e.reason ? (e.reason.message || String(e.reason)) : 'Promise rejected' }
            }, '*');
          });

          (function() {
            var lastHeight = 0;
            function reportSize() {
              var root = document.getElementById('sandbox-root');
              if (!root) return;
              var rectHeight = Math.ceil(root.getBoundingClientRect().height);
              var nextHeight = Math.max(rectHeight + 24, 60);
              if (nextHeight !== lastHeight) {
                lastHeight = nextHeight;
                window.parent.postMessage({
                  type: 'sandbox_resize',
                  payload: { height: nextHeight }
                }, '*');
              }
            }
            window.addEventListener('load', reportSize);
            if (typeof ResizeObserver !== 'undefined') {
              var ro = new ResizeObserver(function() {
                reportSize();
              });
              document.addEventListener('DOMContentLoaded', function() {
                var root = document.getElementById('sandbox-root');
                if (root) ro.observe(root);
                reportSize();
              });
            }
          })();
        </script>
        <style>
          :root {
            ${cssVarBlock}
          }
          html, body {
            background-color: var(--background);
            color: var(--foreground);
            font-family: system-ui, -apple-system, sans-serif;
            margin: 0;
            padding: 0;
          }
          body {
            padding: 12px;
            overflow-x: hidden;
            display: flex;
            flex-direction: column;
            align-items: center;
            box-sizing: border-box;
          }
        </style>
      </head>
      <body>
        <div id="sandbox-root" style="width: 100%; max-width: 400px; display: flex; flex-direction: column; align-items: center;">
          ${srcDoc}
        </div>
      </body>
    </html>
  `;
  }, [srcDoc, theme]);

  useEffect(() => {
    hasLoadedRef.current = false;
  }, [combinedSrcDoc]);

  const postToSandbox = useCallback((type: 'widget_init' | 'widget_update', payload: Record<string, any>) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      widgetId ? { type, payload, widgetId } : { type, payload },
      '*'
    );
  }, [widgetId]);

  const handleIframeLoad = useCallback(() => {
    hasLoadedRef.current = true;
    const payload = activeStateRef.current ?? {};
    prevSerializedStateRef.current = JSON.stringify(payload);
    postToSandbox('widget_init', payload);
  }, [postToSandbox]);

  useEffect(() => {
    if (state === undefined) return;
    const serialized = JSON.stringify(state);
    if (prevSerializedStateRef.current === serialized) return;
    prevSerializedStateRef.current = serialized;
    if (hasLoadedRef.current) {
      postToSandbox('widget_update', state);
    }
  }, [state, postToSandbox]);

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) {
        return;
      }

      const data = e.data;
      if (
        isRecord(data) &&
        data.type === 'sandbox_resize' &&
        isRecord(data.payload) &&
        typeof data.payload.height === 'number' &&
        Number.isFinite(data.payload.height) &&
        data.payload.height > 0
      ) {
        if (isAutoResize) {
          const clampedHeight = Math.min(Math.max(Math.ceil(data.payload.height), 60), 4000);
          setMeasuredHeight(`${clampedHeight}px`);
        }
        return;
      }

      if (!isValidSandboxMessage(data)) {
        return;
      }

      if (data.type === 'state_change') {
        onStateChangeRef.current?.(data.payload);
      } else if (data.type === 'sandbox_error') {
        onErrorRef.current?.(data.payload);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isAutoResize]);

  const resolvedHeight = isAutoResize
    ? (measuredHeight ?? (!height || height === 'auto' ? '180px' : height))
    : (height ?? '180px');

  return (
    <iframe
      ref={iframeRef}
      srcDoc={combinedSrcDoc}
      sandbox="allow-scripts"
      onLoad={handleIframeLoad}
      style={{ width: '100%', height: resolvedHeight, borderRadius: '12px' }}
      className={`bg-background border border-border transition-colors duration-200 ${className ?? ''}`.trim()}
    />
  );
};

