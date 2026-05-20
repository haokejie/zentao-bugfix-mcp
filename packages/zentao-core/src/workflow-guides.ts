import workflowGuideData from '../data/workflow-guides.json'
import { ToolError } from './utils/result.js'

export const WORKFLOW_GUIDE_TOPIC_IDS = [
  'index',
  'workflow-bugfix',
  'mcp-tools',
  'api-catalog',
  'api-bugs',
  'api-context',
  'write-actions',
  'attachments',
  'failure-handling'
] as const

export type WorkflowGuideTopicId = typeof WORKFLOW_GUIDE_TOPIC_IDS[number]

type WorkflowGuideTopic = {
  id: string
  title: string
  source: string
  recommendedNextTopics: string[]
  content: string
}

type WorkflowGuideData = {
  name: string
  version: string
  defaultTopic: WorkflowGuideTopicId
  generatedFrom: string
  topics: WorkflowGuideTopic[]
}

const workflowGuides = workflowGuideData as WorkflowGuideData

export type GetWorkflowGuideOptions = {
  topic?: WorkflowGuideTopicId
}

export function getWorkflowGuide({ topic = workflowGuides.defaultTopic }: GetWorkflowGuideOptions = {}) {
  const guide = workflowGuides.topics.find((item) => item.id === topic)

  if (!guide) {
    throw new ToolError('WORKFLOW_GUIDE_TOPIC_NOT_FOUND', `Workflow guide topic not found: ${topic}`, {
      availableTopics: WORKFLOW_GUIDE_TOPIC_IDS
    })
  }

  return {
    name: workflowGuides.name,
    version: workflowGuides.version,
    generatedFrom: workflowGuides.generatedFrom,
    topic: guide.id,
    title: guide.title,
    source: guide.source,
    content: guide.content,
    recommendedNextTopics: guide.recommendedNextTopics,
    availableTopics: workflowGuides.topics.map((item) => ({
      id: item.id,
      title: item.title
    }))
  }
}
