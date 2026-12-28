import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=p=>readFileSync(p,'utf8')
const css=read('app/workspace.css'), ui=read('components/StudyApp.tsx'),layout=read('app/layout.tsx')
assert.doesNotMatch(ui,/style=|[—]|\p{Extended_Pictographic}|\bTODO\b|unlock your potential/iu)
assert.doesNotMatch(css,/gradient\(|backdrop-filter|#[\da-f]{3,8}\b|rgba?\(|\dpx(?!\)\s*\{)/i)
for(const n of ['globals','redesign-tokens','workspace'])assert(layout.includes('./'+n+'.css'))
for(const n of ['chat','tutor','memory','export','sources','upload','drive/status','classroom'])assert(ui.includes('/api/'+n))
for(const name of ['VoiceInput','MathText','MermaidDiagram','allChapters','/logo.svg'])assert(ui.includes(name))
console.log('Integrated UI static checks passed')
