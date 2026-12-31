import { useState } from 'react'
import {
  Button,
  ChatBlock,
  ChatMessage,
  ChatPane,
  Chip,
} from '@metacensus/library-ui'

const SUGGESTIONS = [
  'Summarize the trial',
  'List its risks of bias',
  'Compare with the last survey',
  'Draft a conclusion',
]

const EARLIER = [
  'Read the trial in this survey.',
  'Read. It is a randomized trial of 240 patients.',
]

/** The survey agent's pane; with `earlier`, a button above it loads the
 *  thread's earlier history into its top. */
export default function ChatPanes({ earlier = false }: { earlier?: boolean }) {
  const [sent, setSent] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [history, setHistory] = useState(false)
  return (
    <div>
      {earlier && (
        <Button
          variant="secondary"
          size="compact"
          onClick={() => setHistory(true)}
        >
          Load earlier messages
        </Button>
      )}
      <div
        style={{
          blockSize: '28rem',
          marginBlockStart: earlier ? '1rem' : undefined,
        }}
      >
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
          {history &&
            EARLIER.map((text, i) => (
              <ChatMessage key={`earlier ${i}`} from={i ? 'agent' : 'member'}>
                {text}
              </ChatMessage>
            ))}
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
    </div>
  )
}
