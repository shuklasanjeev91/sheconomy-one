export type {
  AiAssistAction,
  AiAssistActionType,
  AiAssistMessage,
  AiContext,
  AiDeepLink,
  AiFeedbackParams,
  AiProduct,
  AiRouteContext,
  AiSuggestion,
  CommentDraftParams,
  CommentDraftResult,
  CommentSuggestionParams,
  FetchAiSuggestionsParams,
  MeetingDraftParams,
  MeetingDraftResult,
  PostDraftParams,
  PostDraftResult,
  PostSuggestionChip,
  WritingIssue,
  SendAiMessageParams,
  SendAiMessageResult,
  ShopDraftParams,
  ShopDraftResult,
} from '~/lib/ai/types'
export type { ListingAssistHandlers } from '~/lib/ai/assist-actions'
export { parseAiAssistActions } from '~/lib/ai/assist-actions'

export {
  draftCommentWithAi,
  draftMeetingWithAi,
  draftPostWithAi,
  draftShopWithAi,
  fetchAiSuggestions,
  fetchChatSuggestions,
  fetchCommentSuggestions,
  fetchPostSuggestions,
  fetchWritingIssues,
  sendAiMessage,
  sendAiSuggestionFeedback,
} from '~/lib/ai/client'
export { aiProductLabel, resolveAiRouteContext } from '~/lib/ai/context'
export {
  routeSherpaAgent,
  resolveSherpaRoute,
  sherpaAgentLabel,
  sherpaFamilyFromAgent,
  wantsHumanHandoff,
  SHERPA_AGENT_META,
  SHERPA_AGENTS,
  SHERPA_SPECIALISTS,
  SHERPA_SPECIALIST_META,
} from '~/lib/ai/orchestrator'
export type { SherpaAgent, SherpaRoute, SherpaFamily, SherpaSpecialistId } from '~/lib/ai/orchestrator'
export { SHERPA_TOOLS, getSherpaTool } from '~/lib/ai/tools'
export type { SherpaToolName } from '~/lib/ai/tools'
export { cancelSherpaTurn, editSherpaTurnPreview, prepareSherpaTurn, resumeSherpaWorkflow } from '~/lib/ai/engine'
export { confirmAndExecuteSherpaWorkflow } from '~/lib/ai/execute'
export { cancelSherpaWorkflow } from '~/lib/ai/workflows'
export type { SherpaWorkflow, SherpaPreview } from '~/lib/ai/workflows'
export { localAiSuggestionChips, productQuickTools } from '~/lib/ai/product-quick-tools'
export type { ProductQuickTool } from '~/lib/ai/product-quick-tools'
