export interface LLMConfig {
  provider: 'openai' | 'anthropic' | 'gemini' | 'ollama';
  apiKey?: string;
  endpoint?: string;
  model?: string;
}

export interface LlmWidgetResult {
  code: string;
  text: string;
  error?: string;
  usedFallback?: boolean;
  editProposal?: string;
}

const WIDGET_SYSTEM_PROMPT = 'You are an expert AI Widget generator. Output only HTML code.';

export const WIDGET_TEMPLATES: Record<string, string> = {
  clock: `
    <div style="display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--foreground);">
      <div id="clock-face" style="width: 100px; height: 100px; border-radius: 50%; border: 3px solid var(--primary); position: relative; background: transparent;">
        <div id="hour-hand" style="width: 4px; height: 30px; background: var(--foreground); position: absolute; left: 48px; top: 20px; transform-origin: bottom center; border-radius: 2px;"></div>
        <div id="minute-hand" style="width: 2.5px; height: 40px; background: var(--foreground); position: absolute; left: 48.75px; top: 10px; transform-origin: bottom center; border-radius: 1px;"></div>
        <div id="second-hand" style="width: 1px; height: 45px; background: var(--danger, #dc2626); position: absolute; left: 49.5px; top: 5px; transform-origin: bottom center;"></div>
        <div style="width: 6px; height: 6px; background: var(--primary); border-radius: 50%; position: absolute; left: 47px; top: 47px;"></div>
      </div>
      <div id="digital-time" style="font-size: 14px; font-weight: bold; font-family: monospace; color: var(--foreground);">12:00:00 PM</div>
    </div>
    <script>
      function updateClock() {
        const now = new Date();
        const hrs = now.getHours();
        const mins = now.getMinutes();
        const secs = now.getSeconds();
        
        const hrDeg = (hrs % 12) * 30 + mins * 0.5;
        const minDeg = mins * 6;
        const secDeg = secs * 6;
        
        document.getElementById('hour-hand').style.transform = 'rotate(' + hrDeg + 'deg)';
        document.getElementById('minute-hand').style.transform = 'rotate(' + minDeg + 'deg)';
        document.getElementById('second-hand').style.transform = 'rotate(' + secDeg + 'deg)';
        
        document.getElementById('digital-time').innerText = now.toLocaleTimeString();
      }
      setInterval(updateClock, 1000);
      updateClock();
    </script>
  `,
  calculator: `
    <div style="background: var(--card, var(--background)); color: var(--foreground); border: 1px solid var(--border); border-radius: 12px; padding: 12px; display: grid; gap: 8px; width: 180px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
      <input id="calc-display" type="text" readonly style="width: 100%; border: 1px solid var(--border); background: var(--background); color: var(--foreground); text-align: right; padding: 8px; border-radius: 6px; font-size: 14px; box-sizing: border-box;" value="0" />
      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;">
        <button onclick="press('C')" style="grid-column: span 2; background: #b91c1c; color: #ffffff; border: none; padding: 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">C</button>
        <button onclick="press('/')" style="background: var(--primary); color: var(--primary-foreground); border: none; padding: 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">/</button>
        <button onclick="press('*')" style="background: var(--primary); color: var(--primary-foreground); border: none; padding: 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">*</button>
        
        <button onclick="press('7')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">7</button>
        <button onclick="press('8')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">8</button>
        <button onclick="press('9')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">9</button>
        <button onclick="press('-')" style="background: var(--primary); color: var(--primary-foreground); border: none; padding: 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">-</button>
        
        <button onclick="press('4')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">4</button>
        <button onclick="press('5')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">5</button>
        <button onclick="press('6')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">6</button>
        <button onclick="press('+')" style="background: var(--primary); color: var(--primary-foreground); border: none; padding: 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">+</button>
        
        <button onclick="press('1')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">1</button>
        <button onclick="press('2')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">2</button>
        <button onclick="press('3')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">3</button>
        <button onclick="press('=')" style="grid-row: span 2; background: #047857; color: #ffffff; border: none; padding: 8px; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer;">=</button>
        
        <button onclick="press('0')" style="grid-column: span 2; background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">0</button>
        <button onclick="press('.')" style="background: var(--secondary, var(--muted)); color: var(--secondary-foreground, var(--foreground)); border: 1px solid var(--border); padding: 8px; border-radius: 6px; font-size: 11px; cursor: pointer;">.</button>
      </div>
    </div>
    <script>
      function safeMath(expr) {
        expr = expr.replace(/\\s+/g, '');
        if (expr.startsWith('-')) expr = '0' + expr;
        const tokens = expr.match(/(?:\\d*\\.\\d+|\\d+)|[+\\-*/]/g);
        if (!tokens) return NaN;
        for(let i=0; i<tokens.length; i++) {
          if (i % 2 === 0) {
            if (isNaN(parseFloat(tokens[i]))) return NaN;
          } else {
            if (!/^[+\\-*/]$/.test(tokens[i])) return NaN;
          }
        }
        if (tokens.length % 2 === 0) return NaN;
        for (let i = 1; i < tokens.length; i += 2) {
          if (tokens[i] === '*' || tokens[i] === '/') {
            const a = parseFloat(tokens[i-1]);
            const b = parseFloat(tokens[i+1]);
            tokens.splice(i-1, 3, tokens[i] === '*' ? a * b : a / b);
            i -= 2;
          }
        }
        let result = parseFloat(tokens[0]);
        for (let i = 1; i < tokens.length; i += 2) {
          const b = parseFloat(tokens[i+1]);
          if (tokens[i] === '+') result += b;
          if (tokens[i] === '-') result -= b;
        }
        return result;
      }
      const display = document.getElementById('calc-display');
      window.press = function(val) {
        if (val === 'C') {
          display.value = '0';
        } else if (val === '=') {
          try {
            if (/^[0-9+*/. -]+$/.test(display.value)) {
              const res = safeMath(display.value);
              display.value = isNaN(res) ? 'Error' : String(res);
            } else {
              display.value = 'Error';
            }
          } catch(e) {
            display.value = 'Error';
          }
        } else {
          if (display.value === '0' || display.value === 'Error') {
            display.value = val;
          } else {
            display.value += val;
          }
        }
      }
    </script>
  `,
  todo: `
    <div style="width: 100%; max-width: 220px; background: var(--card, var(--background)); color: var(--foreground); border: 1px solid var(--border); padding: 12px; border-radius: 12px; display: flex; flex-direction: column; gap: 8px;">
      <h4 style="margin: 0; font-size: 12px; font-weight: bold; color: var(--foreground);">Quick Tasks</h4>
      <div style="display: flex; gap: 4px;">
        <input id="todo-in" type="text" style="flex: 1; border: 1px solid var(--border); background: var(--background); color: var(--foreground); font-size: 10px; padding: 4px; border-radius: 4px;" placeholder="Add new task..." />
        <button onclick="addTodo()" style="background: var(--primary); border: none; color: var(--primary-foreground); padding: 4px 8px; border-radius: 4px; font-size: 10px; font-weight: 600; cursor: pointer;">Add</button>
      </div>
      <ul id="todo-list" style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; max-height: 80px; overflow-y: auto; font-size: 10px;">
        <li style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); padding: 2px 0;">
          <span>Draft proposal</span>
          <button onclick="this.parentNode.remove()" aria-label="Delete task" style="background: none; border: none; color: var(--danger, #dc2626); font-size: 10px; font-weight: 600; cursor: pointer;">✕</button>
        </li>
      </ul>
    </div>
    <script>
      window.addTodo = function() {
        const input = document.getElementById('todo-in');
        if (!input.value.trim()) return;
        const li = document.createElement('li');
        li.style.display = 'flex';
        li.style.justifyContent = 'space-between';
        li.style.alignItems = 'center';
        li.style.borderBottom = '1px solid var(--border)';
        li.style.padding = '2px 0';
        // 🛡️ Sentinel: Prevent XSS by using textContent
        const span = document.createElement('span');
        span.textContent = input.value;
        const btn = document.createElement('button');
        btn.onclick = function() { this.parentNode.remove(); };
        btn.setAttribute('aria-label', 'Delete task');
        btn.style.cssText = 'background: none; border: none; color: var(--danger, #dc2626); font-size: 10px; font-weight: 600; cursor: pointer;';
        btn.textContent = '✕';
        li.appendChild(span);
        li.appendChild(btn);
        document.getElementById('todo-list').appendChild(li);
        input.value = '';
      }
    </script>
  `
};

interface ProviderRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, any>;
  parseResponse: (data: any) => string | undefined;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:html|xml|svg)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  return match ? match[1].trim() : raw;
}

function sanitizeErrorMessage(err: unknown, apiKey?: string): string {
  let msg = err instanceof Error ? err.message : String(err || 'Unknown error');
  msg = msg.replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
  if (apiKey) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  return msg;
}

async function extractErrorMessage(res: Response): Promise<string> {
  const statusPart = typeof res.status === 'number' ? `HTTP ${res.status}` : 'HTTP error';
  try {
    if (typeof res.json === 'function') {
      const errBody = await res.json();
      const msg =
        errBody?.error?.message ??
        (typeof errBody?.error === 'string' ? errBody.error : undefined) ??
        errBody?.message;
      if (typeof msg === 'string' && msg.trim()) {
        return `${statusPart}: ${msg.trim()}`;
      }
    }
  } catch {
    // Fall through to plain text extraction
  }
  try {
    if (typeof res.text === 'function') {
      const text = (await res.text()).trim();
      if (text) {
        return `${statusPart}: ${text.slice(0, 200)}`;
      }
    }
  } catch {
    // Ignore text read failures
  }
  return res.statusText ? `${statusPart}: ${res.statusText}` : statusPart;
}

function buildProviderRequest(prompt: string, config: LLMConfig): ProviderRequest {
  const apiKey = config.apiKey?.trim() || '';
  const customEndpoint = config.endpoint?.trim() || '';

  switch (config.provider) {
    case 'anthropic': {
      const url = customEndpoint || 'https://api.anthropic.com/v1/messages';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      };
      if (apiKey) {
        headers['x-api-key'] = apiKey;
      }
      return {
        url,
        headers,
        body: {
          model: config.model || 'claude-3-5-sonnet-latest',
          max_tokens: 2048,
          system: WIDGET_SYSTEM_PROMPT,
          messages: [
            { role: 'user', content: prompt }
          ]
        },
        parseResponse: (data: any) => {
          if (!Array.isArray(data?.content)) return undefined;
          const textBlock =
            data.content.find((block: any) => block?.type === 'text' && typeof block?.text === 'string') ??
            data.content[0];
          return typeof textBlock?.text === 'string' ? textBlock.text : undefined;
        }
      };
    }

    case 'gemini': {
      const model = config.model || 'gemini-2.5-flash';
      let url: string;
      if (customEndpoint) {
        if (apiKey && !/[?&]key=/.test(customEndpoint)) {
          url = `${customEndpoint}${customEndpoint.includes('?') ? '&' : '?'}key=${encodeURIComponent(apiKey)}`;
        } else {
          url = customEndpoint;
        }
      } else {
        url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      }

      return {
        url,
        headers: {
          'Content-Type': 'application/json',
        },
        body: {
          systemInstruction: {
            parts: [{ text: WIDGET_SYSTEM_PROMPT }]
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }]
            }
          ]
        },
        parseResponse: (data: any) => {
          const parts = data?.candidates?.[0]?.content?.parts;
          if (!Array.isArray(parts) || parts.length === 0) return undefined;
          const textParts = parts
            .map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
            .filter(Boolean);
          return textParts.length > 0 ? textParts.join('') : undefined;
        }
      };
    }

    case 'ollama': {
      const rawBase = (customEndpoint || 'http://localhost:11434').replace(/\/+$/, '');
      const isOpenAiCompat = rawBase.endsWith('/v1/chat/completions');
      const isExplicitOllama = rawBase.endsWith('/api/chat') || rawBase.endsWith('/api/generate');
      const url = isOpenAiCompat || isExplicitOllama ? rawBase : `${rawBase}/api/chat`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }
      const model = config.model || 'llama3.2';
      const messages = [
        { role: 'system', content: WIDGET_SYSTEM_PROMPT },
        { role: 'user', content: prompt }
      ];
      return {
        url,
        headers,
        body: isOpenAiCompat
          ? { model, messages }
          : { model, stream: false, messages },
        parseResponse: (data: any) => {
          const content =
            data?.message?.content ??
            data?.choices?.[0]?.message?.content ??
            data?.response;
          return typeof content === 'string' ? content : undefined;
        }
      };
    }

    case 'openai':
    default: {
      const url = customEndpoint || 'https://api.openai.com/v1/chat/completions';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }
      return {
        url,
        headers,
        body: {
          model: config.model || 'gpt-4o',
          messages: [
            { role: 'system', content: WIDGET_SYSTEM_PROMPT },
            { role: 'user', content: prompt }
          ]
        },
        parseResponse: (data: any) => {
          const content = data?.choices?.[0]?.message?.content;
          return typeof content === 'string' ? content : undefined;
        }
      };
    }
  }
}

export async function requestLlmWidget(prompt: string, config?: LLMConfig): Promise<LlmWidgetResult> {
  const apiKey = config?.apiKey?.trim() || '';
  const customEndpoint = config?.endpoint?.trim() || '';
  const shouldCallProvider =
    Boolean(config) &&
    (config!.provider === 'ollama' || Boolean(apiKey) || Boolean(customEndpoint));

  let errorMessage: string | undefined;
  let usedFallback = false;

  if (shouldCallProvider && config) {
    try {
      const req = buildProviderRequest(prompt, config);
      const res = await fetch(req.url, {
        method: 'POST',
        headers: req.headers,
        body: JSON.stringify(req.body)
      });

      const isOk =
        typeof res.ok === 'boolean'
          ? res.ok
          : typeof res.status === 'number'
            ? res.status >= 200 && res.status < 300
            : true;

      if (!isOk) {
        throw new Error(await extractErrorMessage(res));
      }

      const data = await res.json();
      const rawContent = req.parseResponse(data);
      if (typeof rawContent !== 'string' || !rawContent.trim()) {
        throw new Error(`Invalid or empty response from ${config.provider} provider`);
      }

      const code = stripCodeFences(rawContent);
      if (code.startsWith('PROPOSED_EDIT:')) {
        return {
          code,
          editProposal: code.replace(/^PROPOSED_EDIT:\s*/i, '').trim(),
          text: 'Prepared a proposed document edit for your review.'
        };
      }

      return {
        code,
        text:
          config.provider === 'ollama' && !apiKey
            ? 'Successfully generated widget using Ollama!'
            : 'Successfully generated widget using BYOK LLM key!'
      };
    } catch (e) {
      console.error('LLM API call failed, falling back to mock generator');
      errorMessage = sanitizeErrorMessage(e, apiKey);
      usedFallback = true;
    }
  }

  const cleanPrompt = prompt.toLowerCase();
  let selectedCode = WIDGET_TEMPLATES.todo;
  let widgetName = 'Quick Tasks Todo';
  let editProposal: string | undefined;

  if (cleanPrompt.includes('jam') || cleanPrompt.includes('clock') || cleanPrompt.includes('time')) {
    selectedCode = WIDGET_TEMPLATES.clock;
    widgetName = 'Analog Clock';
  } else if (cleanPrompt.includes('kalkulator') || cleanPrompt.includes('calc') || cleanPrompt.includes('math')) {
    selectedCode = WIDGET_TEMPLATES.calculator;
    widgetName = 'Mini Calculator';
  } else if (cleanPrompt.includes('edit') || cleanPrompt.includes('rewrite') || cleanPrompt.includes('propose')) {
    // Return a mock proposed edit
    editProposal =
      'Here is an improved version of the document based on your request.\n- Organized bullet points\n- Refined tone\n- Corrected typos';
    selectedCode = `PROPOSED_EDIT: ${editProposal}`;
    widgetName = 'Document Edit';
  }

  return new Promise(resolve => {
    setTimeout(() => {
      const baseText = editProposal
        ? 'Prepared a proposed document edit for your review.'
        : `Successfully compiled a secure HTML/JS widget for "${widgetName}".`;
      resolve({
        code: selectedCode,
        text: errorMessage ? `LLM request failed (${errorMessage}). Fallback: ${baseText}` : baseText,
        ...(editProposal ? { editProposal } : {}),
        ...(usedFallback ? { usedFallback: true } : {}),
        ...(errorMessage ? { error: errorMessage } : {})
      });
    }, 800);
  });
}

