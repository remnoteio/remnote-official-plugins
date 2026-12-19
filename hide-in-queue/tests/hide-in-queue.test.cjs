const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { pathToFileURL } = require("node:url");

test("Hide in Queue preserves the queue renderer's context contract", async (t) => {
	const chromium = process.env.CHROMIUM_BIN;
	assert.ok(chromium, "Set CHROMIUM_BIN to an automated Chromium executable.");
	const source = fs.readFileSync(path.join(__dirname, "../src/widgets/index.tsx"), "utf8");
	const css = source.match(/const CSS = `([\s\S]*?)`;/)?.[1];
	assert.ok(css, "The plugin's registered CSS must be available.");
	const temp = fs.mkdtempSync(path.join(os.tmpdir(), "hide-in-queue-test-"));
	try {
		// These are the external renderer shapes observed in RemNote 1.30.10.
		const cases = [
			["Compact / Editor-like", "", true, false],
			["Focused flat", "queue-beautiful-hierarchy-tree", false, true],
			["Focused complex", "queue-beautiful-hierarchy-tree", true, true],
		];
		const fixture = path.join(temp, "queue.html");
		fs.writeFileSync(fixture, `<!doctype html><meta charset="utf-8">
<style>
body { font: 16px/1.5 sans-serif; }
section { margin: 24px; }
.rn-queue-rem { position: relative; display: inline-block; }
.rn-bullet-container { position: absolute; left: -24px; width: 6px; height: 24px; }
.rn-question-rem { margin-left: 24px; }
.rn-queue__content--answer-hidden .answer { display: none; }
</style>
<style id="plugin">${css}</style>
${cases.map(([name, hierarchyClass, bullet, wrapped], i) => `
<section data-case="${name}"><div class="rn-queue__content rn-queue__content--answer-hidden">
 <div class="${hierarchyClass}">
  <div class="sibling"><span class="RichTextViewer">Unrelated context</span></div>
  <div data-queue-rem-container-tags="hide-in-queue" class="tagged">
   <span class="rn-queue-rem">${bullet ? '<span class="rn-bullet-container">•</span>' : ''}${wrapped ? '<span class="queue-beautiful-concept-descriptor-context-line">' : ''}<span class="RichTextViewer ancestor">Hidden ancestor</span>${wrapped ? '<span>Concept icon</span></span>' : ''}</span>
   <div class="rn-question-rem" data-queue-rem-container-tags="hide-in-queue">
    <span class="rn-queue-rem"><span class="RichTextViewer question">Visible question ${i}</span></span>
    <span class="answer">Visible answer</span>
   </div>
  </div>
  <div data-queue-rem-container-tags="remove-from-queue"><span class="rn-queue-rem removed">Removed ancestor</span><div class="removal-child">Retained child</div></div>
 </div>
</div></section>`).join("")}
<pre id="results"></pre><script>
const visible = element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
const results = [...document.querySelectorAll('section')].map(section => {
 const content = section.querySelector('.rn-queue__content');
 const tagged = section.querySelector('.tagged');
 const row = tagged.querySelector(':scope > .rn-queue-rem');
 const ancestor = section.querySelector('.ancestor');
 const question = section.querySelector('.question');
 const placeholder = () => [row, ...row.querySelectorAll('.rn-bullet-container, .rem-bullet__document')]
  .map(element => getComputedStyle(element, '::after').content)
  .filter(content => content !== 'none' && content !== 'normal').join(',') || 'none';
 const front = {
  ancestorHidden: !visible(ancestor),
  placeholder: placeholder(),
  rowHasHeight: row.getBoundingClientRect().height > 12,
  questionBelowRow: question.getBoundingClientRect().top >= row.getBoundingClientRect().bottom,
  questionVisible: visible(question),
  siblingVisible: visible(section.querySelector('.sibling')),
  answerHidden: !visible(section.querySelector('.answer')),
  removedHidden: !visible(section.querySelector('.removed')),
  removalChildVisible: visible(section.querySelector('.removal-child')),
 };
 content.classList.remove('rn-queue__content--answer-hidden');
 const revealed = visible(ancestor) && visible(question) && visible(section.querySelector('.answer')) && placeholder() === 'none';
 content.classList.add('rn-queue__content--answer-hidden');
 tagged.removeAttribute('data-queue-rem-container-tags');
 const untagged = visible(ancestor) && visible(question) && placeholder() === 'none';
 tagged.setAttribute('data-queue-rem-container-tags', 'hide-in-queue');
 document.querySelector('#plugin').disabled = true;
 const inactive = visible(ancestor) && visible(question) && placeholder() === 'none';
 document.querySelector('#plugin').disabled = false;
 return { name: section.dataset.case, front, revealed, untagged, inactive };
});
document.querySelector('#results').textContent = JSON.stringify(results);
</script>`);
		const html = execFileSync(chromium, [
			"--headless", "--disable-gpu", "--no-sandbox", "--no-first-run",
			"--disable-background-networking", "--disable-component-update",
			"--host-resolver-rules=MAP * 0.0.0.0",
			`--user-data-dir=${path.join(temp, "profile")}`,
			"--dump-dom", pathToFileURL(fixture).href,
		], { encoding: "utf8", timeout: 20_000, maxBuffer: 2 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
		const results = JSON.parse(html.match(/<pre id="results">(.*?)<\/pre>/s)?.[1] ?? "null");
		assert.ok(Array.isArray(results), "Chromium must execute the compatibility fixture.");
		for (const result of results) {
			await t.test(result.name, () => {
				assert.equal(result.front.ancestorHidden, true, "The tagged ancestor must be hidden before reveal.");
				assert.equal(result.front.placeholder, '"Hidden in queue"');
				for (const key of ["rowHasHeight", "questionBelowRow", "questionVisible", "siblingVisible", "answerHidden", "removedHidden", "removalChildVisible"]) {
					assert.equal(result.front[key], true, key);
				}
				assert.equal(result.revealed, true, "Reveal must restore the ancestor and answer.");
				assert.equal(result.untagged, true, "Removing the powerup must restore ordinary context.");
				assert.equal(result.inactive, true, "Disabling plugin styles must restore ordinary context.");
			});
		}
	} finally {
		fs.rmSync(temp, { recursive: true, force: true });
	}
});
