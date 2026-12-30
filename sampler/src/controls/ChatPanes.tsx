import { useState } from 'react'
import { ChatBlock, ChatMessage, ChatPane, Chip } from '@metacensus/library-ui'

const SUGGESTIONS = [
  'Summarize the trial',
  'List its risks of bias',
  'Compare with the last survey',
  'Draft a conclusion',
]

export default function ChatPanes() {
  const [sent, setSent] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  return (
    <div style={{ blockSize: '28rem' }}>
      <ChatPane
        title="Survey agent"
        meta={<Chip>Reading</Chip>}
        suggestions={SUGGESTIONS}
        onSuggest={setDraft}
        draft={draft}
        onDraftChange={setDraft}
        onSend={(text) => setSent((all) => [...all, text])}
        working={
          sent.length > 0 ? 'Survey agent is reading your message' : undefined
        }
      >
        <ChatMessage from="member">
          Which outcome did the trial report?
        </ChatMessage>
        <ChatMessage from="agent">
          It reported grade 2+ toxicity at twelve weeks.
        </ChatMessage>
        <ChatBlock edge="agent" title="Where it reads this">
          Table 2, row 4, the intention-to-treat population.
        </ChatBlock>
        <ChatBlock edge="code" title="The query">
          <code>select outcome from trial where week = 12</code>
        </ChatBlock>
        <ChatBlock edge="confirmed" id="run-1" label="Run 1">
          Confirmed against Table 2.
        </ChatBlock>
        {sent.map((text, i) => (
          <ChatMessage key={i} from="member">
            {text}
          </ChatMessage>
        ))}
      </ChatPane>
    </div>
  )
}
