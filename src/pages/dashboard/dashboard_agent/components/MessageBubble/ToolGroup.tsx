/**
 * ToolGroup — renders a group of tool call cards.
 *
 * The inline connect UI is now embedded directly inside ToolCallCard
 * (InlineConnectPanel) when a [needs_setup:...] signal is detected.
 */

import type { ContentBlock } from '../../types';
import { ToolCallCard } from '../ToolCallCard';

interface ToolGroupProps {
  toolCalls: ContentBlock & { type: 'tool_group' };
  onApproveTool?: (toolCallId: string, args: Record<string, unknown>) => void;
  onRejectTool?: (toolCallId: string) => void;
}

export const ToolGroup = ({ toolCalls, onApproveTool, onRejectTool }: ToolGroupProps) => (
  <div className="space-y-1 w-full">
    {toolCalls.toolCalls.map((tc) => (
      <div key={tc.id}>
        <ToolCallCard
          toolCall={tc}
          onApprove={onApproveTool}
          onReject={onRejectTool}
        />
      </div>
    ))}
  </div>
);
