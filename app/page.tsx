'use client'

import { useState, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { uploadToRag } from '@/lib/ragKnowledgeBase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Progress } from '@/components/ui/progress'
import {
  FiFileText,
  FiUpload,
  FiDownload,
  FiCopy,
  FiCheckCircle,
  FiXCircle,
  FiAlertCircle,
  FiMenu,
  FiX,
  FiSearch,
  FiMessageSquare,
  FiSend,
  FiHome,
  FiPlus,
  FiCalendar,
  FiTrendingUp,
  FiChevronRight
} from 'react-icons/fi'
import { Loader2 } from 'lucide-react'

const AGENT_ID = '698ee15c1ffc6087c4bb6bd5'
const RAG_ID = '698edd82869797813b07c657'

interface Requirement {
  category: string
  description: string
  status: string
}

interface Timeline {
  submissionDeadline: string
  qaDeadline: string
  decisionDate: string
}

interface EvaluationCriterion {
  name: string
  weight: number
  alignmentScore: number
}

interface Recommendation {
  decision: string
  confidenceScore: number
  reasoning: string[]
}

interface AnalysisResult {
  executiveSummary: string
  requirements: Requirement[]
  timeline: Timeline
  evaluationCriteria: EvaluationCriterion[]
  recommendation: Recommendation
}

interface StoredAnalysis {
  id: string
  documentName: string
  analysisDate: string
  result: AnalysisResult
  files: string[]
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function getScoreBadgeColor(score: number): string {
  if (score > 70) return 'bg-green-500 text-white'
  if (score >= 40) return 'bg-yellow-500 text-white'
  return 'bg-red-500 text-white'
}

function getDecisionBadgeColor(decision: string): string {
  if (decision.toLowerCase().includes('bid') && !decision.toLowerCase().includes('no')) {
    return 'bg-green-500 text-white'
  }
  return 'bg-red-500 text-white'
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).catch(() => {})
}

export default function Home() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [currentView, setCurrentView] = useState<'dashboard' | 'upload' | 'results'>('dashboard')
  const [analyses, setAnalyses] = useState<StoredAnalysis[]>([])
  const [selectedAnalysis, setSelectedAnalysis] = useState<StoredAnalysis | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')

  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [companyCapabilities, setCompanyCapabilities] = useState('')
  const [dealThreshold, setDealThreshold] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState('')
  const [analysisError, setAnalysisError] = useState('')

  const [chatOpen, setChatOpen] = useState(false)
  const [chatMessages, setChatMessages] = useState<Array<{role: 'user' | 'assistant', content: string}>>([])
  const [chatInput, setChatInput] = useState('')
  const [isChatting, setIsChatting] = useState(false)

  const [sampleDataMode, setSampleDataMode] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem('rfp_analyses')
    if (stored) {
      try {
        setAnalyses(JSON.parse(stored))
      } catch (e) {
        // Invalid data, ignore
      }
    }

    if (sampleDataMode) {
      generateSampleData()
    }
  }, [])

  useEffect(() => {
    if (sampleDataMode) {
      generateSampleData()
    } else {
      const stored = localStorage.getItem('rfp_analyses')
      if (stored) {
        try {
          setAnalyses(JSON.parse(stored))
        } catch (e) {
          setAnalyses([])
        }
      } else {
        setAnalyses([])
      }
    }
  }, [sampleDataMode])

  function generateSampleData() {
    const samples: StoredAnalysis[] = [
      {
        id: 'sample-1',
        documentName: 'Federal Cloud Services RFP',
        analysisDate: '2026-02-10T14:30:00Z',
        files: ['cloud-services-rfp.pdf'],
        result: {
          executiveSummary: 'The Federal Cloud Services RFP seeks a comprehensive cloud infrastructure solution for a 5-year contract valued at $12M. The project requires FedRAMP High certification, 99.99% uptime SLA, and multi-region disaster recovery. Key focus areas include secure data migration, hybrid cloud architecture, and 24/7 SOC monitoring.',
          requirements: [
            { category: 'Technical', description: 'FedRAMP High certification required', status: 'Compliant' },
            { category: 'Technical', description: '99.99% uptime SLA with financial penalties', status: 'Compliant' },
            { category: 'Technical', description: 'Multi-region disaster recovery (RPO <1hr, RTO <4hr)', status: 'Compliant' },
            { category: 'Security', description: 'SOC 2 Type II and ISO 27001 certifications', status: 'Compliant' },
            { category: 'Security', description: '24/7 Security Operations Center', status: 'Compliant' },
            { category: 'Operational', description: 'Dedicated account manager and support team', status: 'Compliant' },
            { category: 'Operational', description: 'Quarterly business reviews', status: 'Compliant' }
          ],
          timeline: {
            submissionDeadline: '2026-03-15',
            qaDeadline: '2026-02-28',
            decisionDate: '2026-04-01'
          },
          evaluationCriteria: [
            { name: 'Technical Approach', weight: 35, alignmentScore: 88 },
            { name: 'Past Performance', weight: 25, alignmentScore: 92 },
            { name: 'Pricing', weight: 20, alignmentScore: 75 },
            { name: 'Security Controls', weight: 15, alignmentScore: 95 },
            { name: 'Timeline', weight: 5, alignmentScore: 85 }
          ],
          recommendation: {
            decision: 'Bid',
            confidenceScore: 87,
            reasoning: [
              'Strong alignment with our FedRAMP High certified platform',
              'Existing SOC 2 and ISO 27001 certifications meet requirements',
              'Contract value ($12M) exceeds our minimum threshold',
              'Past performance with similar federal agencies provides competitive advantage',
              'Technical requirements align well with our current service offerings'
            ]
          }
        }
      },
      {
        id: 'sample-2',
        documentName: 'Enterprise SaaS Platform RFP',
        analysisDate: '2026-02-09T10:15:00Z',
        files: ['enterprise-saas-rfp.pdf'],
        result: {
          executiveSummary: 'Enterprise SaaS platform for workforce management targeting 50,000+ employees. 3-year contract valued at $8M with optional 2-year extension. Requires mobile-first design, SSO integration, advanced analytics, and GDPR compliance.',
          requirements: [
            { category: 'Technical', description: 'Mobile-first responsive design', status: 'Compliant' },
            { category: 'Technical', description: 'SSO integration (SAML, OAuth)', status: 'Compliant' },
            { category: 'Technical', description: 'RESTful API with 100+ endpoints', status: 'Partial' },
            { category: 'Security', description: 'GDPR and CCPA compliance', status: 'Compliant' },
            { category: 'Features', description: 'Real-time analytics dashboard', status: 'Compliant' },
            { category: 'Features', description: 'Customizable workflows', status: 'Compliant' }
          ],
          timeline: {
            submissionDeadline: '2026-03-01',
            qaDeadline: '2026-02-20',
            decisionDate: '2026-03-20'
          },
          evaluationCriteria: [
            { name: 'User Experience', weight: 30, alignmentScore: 82 },
            { name: 'Technical Capabilities', weight: 30, alignmentScore: 78 },
            { name: 'Implementation Plan', weight: 20, alignmentScore: 85 },
            { name: 'Cost', weight: 15, alignmentScore: 68 },
            { name: 'Support', weight: 5, alignmentScore: 90 }
          ],
          recommendation: {
            decision: 'Bid',
            confidenceScore: 79,
            reasoning: [
              'Good fit with our existing SaaS platform capabilities',
              'Mobile-first approach aligns with our recent product updates',
              'Strong support infrastructure gives competitive advantage',
              'API coverage at 85% - would need minor enhancement',
              'Timeline is tight but achievable with dedicated team'
            ]
          }
        }
      },
      {
        id: 'sample-3',
        documentName: 'Healthcare Data Analytics RFP',
        analysisDate: '2026-02-08T16:45:00Z',
        files: ['healthcare-analytics-rfp.pdf'],
        result: {
          executiveSummary: 'Healthcare data analytics platform requiring HIPAA compliance, HL7/FHIR integration, predictive modeling, and real-time patient monitoring. 4-year contract valued at $6M with complex data migration from legacy systems.',
          requirements: [
            { category: 'Compliance', description: 'HIPAA compliance with BAA', status: 'Non-Compliant' },
            { category: 'Integration', description: 'HL7 and FHIR standards support', status: 'Non-Compliant' },
            { category: 'Technical', description: 'Real-time data processing (<5 sec latency)', status: 'Partial' },
            { category: 'Analytics', description: 'Predictive modeling with ML capabilities', status: 'Compliant' },
            { category: 'Migration', description: 'Legacy system data migration (10+ systems)', status: 'Partial' }
          ],
          timeline: {
            submissionDeadline: '2026-02-25',
            qaDeadline: '2026-02-18',
            decisionDate: '2026-03-10'
          },
          evaluationCriteria: [
            { name: 'Healthcare Expertise', weight: 35, alignmentScore: 45 },
            { name: 'Technical Solution', weight: 30, alignmentScore: 72 },
            { name: 'Data Security', weight: 20, alignmentScore: 68 },
            { name: 'Cost', weight: 10, alignmentScore: 80 },
            { name: 'Support', weight: 5, alignmentScore: 75 }
          ],
          recommendation: {
            decision: 'No-Bid',
            confidenceScore: 82,
            reasoning: [
              'Lack of HIPAA certification is a critical gap',
              'No existing HL7/FHIR integration experience',
              'Healthcare domain expertise below competitive threshold',
              'Would require 6-12 months to achieve compliance - exceeds timeline',
              'High risk of non-compliance penalties outweighs potential revenue'
            ]
          }
        }
      }
    ]
    setAnalyses(samples)
  }

  function saveAnalysis(analysis: StoredAnalysis) {
    const updated = [analysis, ...analyses]
    setAnalyses(updated)
    localStorage.setItem('rfp_analyses', JSON.stringify(updated))
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || [])
    const validFiles = files.filter(f => {
      const ext = f.name.split('.').pop()?.toLowerCase()
      return ext === 'pdf' || ext === 'docx' || ext === 'doc'
    })

    if (validFiles.length !== files.length) {
      setUploadError('Only PDF and DOCX files are allowed')
    } else {
      setUploadError('')
    }

    setUploadedFiles(validFiles)
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    const files = Array.from(e.dataTransfer.files)
    const validFiles = files.filter(f => {
      const ext = f.name.split('.').pop()?.toLowerCase()
      return ext === 'pdf' || ext === 'docx' || ext === 'doc'
    })

    if (validFiles.length !== files.length) {
      setUploadError('Only PDF and DOCX files are allowed')
    } else {
      setUploadError('')
    }

    setUploadedFiles(validFiles)
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault()
  }

  async function handleAnalyze() {
    if (uploadedFiles.length === 0) {
      setUploadError('Please upload at least one RFP document')
      return
    }

    setIsUploading(true)
    setIsAnalyzing(false)
    setUploadProgress(0)
    setUploadError('')
    setAnalysisError('')

    try {
      setUploadProgress(30)
      await uploadToRag(RAG_ID, uploadedFiles)
      setUploadProgress(100)
      setIsUploading(false)
      setIsAnalyzing(true)

      let message = 'Analyze the uploaded RFP document(s) and provide a comprehensive analysis.'
      if (companyCapabilities) {
        message += ` Our company capabilities: ${companyCapabilities}.`
      }
      if (dealThreshold) {
        message += ` Minimum deal threshold: $${dealThreshold}.`
      }

      const result = await callAIAgent(message, AGENT_ID)

      if (result.success && result.response?.result) {
        const analysisData = result.response.result as AnalysisResult

        const newAnalysis: StoredAnalysis = {
          id: Date.now().toString(),
          documentName: uploadedFiles.map(f => f.name).join(', '),
          analysisDate: new Date().toISOString(),
          result: analysisData,
          files: uploadedFiles.map(f => f.name)
        }

        saveAnalysis(newAnalysis)
        setSelectedAnalysis(newAnalysis)
        setCurrentView('results')
        setUploadedFiles([])
        setCompanyCapabilities('')
        setDealThreshold('')
      } else {
        setAnalysisError('Failed to analyze RFP. Please try again.')
      }
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : 'An error occurred during analysis')
    } finally {
      setIsUploading(false)
      setIsAnalyzing(false)
      setUploadProgress(0)
    }
  }

  async function handleChatSend() {
    if (!chatInput.trim() || !selectedAnalysis || isChatting) return

    const userMessage = chatInput.trim()
    setChatInput('')
    setChatMessages(prev => [...prev, { role: 'user', content: userMessage }])
    setIsChatting(true)

    try {
      const contextMessage = `Based on the RFP analysis for "${selectedAnalysis.documentName}", answer this question: ${userMessage}`
      const result = await callAIAgent(contextMessage, AGENT_ID)

      if (result.success && result.response?.result) {
        const response = typeof result.response.result === 'string'
          ? result.response.result
          : JSON.stringify(result.response.result)
        setChatMessages(prev => [...prev, { role: 'assistant', content: response }])
      } else {
        setChatMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, I could not process your question.' }])
      }
    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'assistant', content: 'An error occurred. Please try again.' }])
    } finally {
      setIsChatting(false)
    }
  }

  function exportAnalysis() {
    if (!selectedAnalysis) return
    const dataStr = JSON.stringify(selectedAnalysis, null, 2)
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr)
    const exportFileDefaultName = `rfp-analysis-${selectedAnalysis.id}.json`
    const linkElement = document.createElement('a')
    linkElement.setAttribute('href', dataUri)
    linkElement.setAttribute('download', exportFileDefaultName)
    linkElement.click()
  }

  const filteredAnalyses = analyses.filter(a => {
    const matchesSearch = a.documentName.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesFilter = filterStatus === 'all' ||
      (filterStatus === 'bid' && a.result.recommendation.decision.toLowerCase().includes('bid') && !a.result.recommendation.decision.toLowerCase().includes('no')) ||
      (filterStatus === 'no-bid' && a.result.recommendation.decision.toLowerCase().includes('no'))
    return matchesSearch && matchesFilter
  })

  const totalAnalyses = analyses.length
  const avgConfidence = analyses.length > 0
    ? Math.round(analyses.reduce((sum, a) => sum + (a.result.recommendation.confidenceScore ?? 0), 0) / analyses.length)
    : 0

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      {/* Sidebar */}
      <div className={`${sidebarOpen ? 'w-64' : 'w-0'} transition-all duration-300 bg-card border-r border-border flex flex-col overflow-hidden`}>
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h1 className="text-xl font-bold">RFP Analyzer</h1>
          <Button variant="ghost" size="sm" onClick={() => setSidebarOpen(false)} className="lg:hidden">
            <FiX className="h-4 w-4" />
          </Button>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <Button
            variant={currentView === 'dashboard' ? 'default' : 'ghost'}
            className="w-full justify-start"
            onClick={() => setCurrentView('dashboard')}
          >
            <FiHome className="mr-2 h-4 w-4" />
            Dashboard
          </Button>
          <Button
            variant={currentView === 'upload' ? 'default' : 'ghost'}
            className="w-full justify-start"
            onClick={() => setCurrentView('upload')}
          >
            <FiPlus className="mr-2 h-4 w-4" />
            New Analysis
          </Button>
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-card border-b border-border p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            {!sidebarOpen && (
              <Button variant="ghost" size="sm" onClick={() => setSidebarOpen(true)}>
                <FiMenu className="h-5 w-5" />
              </Button>
            )}
            <h2 className="text-lg font-semibold">
              {currentView === 'dashboard' && 'Dashboard'}
              {currentView === 'upload' && 'New Analysis'}
              {currentView === 'results' && 'Analysis Results'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">Sample Data</span>
            <button
              onClick={() => setSampleDataMode(!sampleDataMode)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                sampleDataMode ? 'bg-primary' : 'bg-muted'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  sampleDataMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </header>

        {/* Content Area */}
        <ScrollArea className="flex-1">
          <div className="p-6">
            {currentView === 'dashboard' && (
              <div className="space-y-6">
                {/* Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card>
                    <CardHeader className="pb-3">
                      <CardDescription>Total Analyzed</CardDescription>
                      <CardTitle className="text-3xl">{totalAnalyses}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <FiFileText className="mr-2 h-4 w-4" />
                        RFP Documents
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-3">
                      <CardDescription>Average Confidence</CardDescription>
                      <CardTitle className="text-3xl">{avgConfidence}%</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <FiTrendingUp className="mr-2 h-4 w-4" />
                        Decision Confidence
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-3">
                      <CardDescription>Quick Action</CardDescription>
                      <CardTitle className="text-lg">Start New Analysis</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Button onClick={() => setCurrentView('upload')} className="w-full">
                        <FiPlus className="mr-2 h-4 w-4" />
                        New Analysis
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                {/* Search and Filter */}
                <Card>
                  <CardHeader>
                    <CardTitle>Recent Analyses</CardTitle>
                    <CardDescription>View and manage your RFP analyses</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex gap-4">
                      <div className="flex-1 relative">
                        <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                        <Input
                          placeholder="Search by document name..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-10"
                        />
                      </div>
                      <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="px-3 py-2 border border-border rounded-md bg-background text-sm"
                      >
                        <option value="all">All Status</option>
                        <option value="bid">Bid</option>
                        <option value="no-bid">No-Bid</option>
                      </select>
                    </div>

                    {filteredAnalyses.length === 0 ? (
                      <div className="text-center py-12 text-muted-foreground">
                        <FiFileText className="mx-auto h-12 w-12 mb-3 opacity-50" />
                        <p>No analyses found. Start by uploading an RFP document.</p>
                        <Button onClick={() => setCurrentView('upload')} className="mt-4">
                          <FiPlus className="mr-2 h-4 w-4" />
                          New Analysis
                        </Button>
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Document Name</TableHead>
                            <TableHead>Analysis Date</TableHead>
                            <TableHead>Recommendation</TableHead>
                            <TableHead>Confidence</TableHead>
                            <TableHead>Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredAnalyses.map((analysis) => (
                            <TableRow key={analysis.id}>
                              <TableCell className="font-medium">{analysis.documentName}</TableCell>
                              <TableCell>{new Date(analysis.analysisDate).toLocaleDateString()}</TableCell>
                              <TableCell>
                                <Badge className={getDecisionBadgeColor(analysis.result.recommendation.decision)}>
                                  {analysis.result.recommendation.decision}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Badge className={getScoreBadgeColor(analysis.result.recommendation.confidenceScore)}>
                                  {analysis.result.recommendation.confidenceScore}%
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setSelectedAnalysis(analysis)
                                    setCurrentView('results')
                                  }}
                                >
                                  View <FiChevronRight className="ml-1 h-3 w-3" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>

                {/* Agent Status */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Agent Information</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-2 rounded-full bg-green-500" />
                      <span className="text-sm font-medium">RFP Analyzer Agent</span>
                      <span className="text-xs text-muted-foreground">Active</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {currentView === 'upload' && (
              <div className="max-w-3xl mx-auto space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Upload RFP Documents</CardTitle>
                    <CardDescription>Upload PDF or DOCX files for analysis</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div
                      onDrop={handleDrop}
                      onDragOver={handleDragOver}
                      className="border-2 border-dashed border-border rounded-lg p-12 text-center hover:border-primary transition-colors cursor-pointer"
                      onClick={() => document.getElementById('file-input')?.click()}
                    >
                      <FiUpload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                      <p className="text-sm text-muted-foreground mb-2">
                        Drag and drop your RFP files here, or click to browse
                      </p>
                      <p className="text-xs text-muted-foreground">Supports PDF and DOCX files</p>
                      <input
                        id="file-input"
                        type="file"
                        multiple
                        accept=".pdf,.docx,.doc"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </div>

                    {uploadedFiles.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-sm font-medium">Selected Files:</p>
                        {uploadedFiles.map((file, idx) => (
                          <div key={idx} className="flex items-center gap-3 text-sm p-2 bg-muted rounded">
                            <FiFileText className="h-4 w-4" />
                            <span className="flex-1">{file.name}</span>
                            <span className="text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {uploadError && (
                      <div className="flex items-center gap-2 text-sm text-red-500 bg-red-50 dark:bg-red-950 p-3 rounded">
                        <FiAlertCircle className="h-4 w-4" />
                        {uploadError}
                      </div>
                    )}

                    <div className="space-y-4 pt-4 border-t border-border">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Company Capabilities (Optional)</label>
                        <Textarea
                          placeholder="Describe your company's key capabilities, certifications, and competitive advantages..."
                          value={companyCapabilities}
                          onChange={(e) => setCompanyCapabilities(e.target.value)}
                          rows={4}
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium">Minimum Deal Threshold (Optional)</label>
                        <Input
                          type="number"
                          placeholder="e.g., 500000"
                          value={dealThreshold}
                          onChange={(e) => setDealThreshold(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Minimum contract value in USD</p>
                      </div>
                    </div>

                    {isUploading && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-sm">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Uploading documents to knowledge base...
                        </div>
                        <Progress value={uploadProgress} />
                      </div>
                    )}

                    {isAnalyzing && (
                      <div className="flex items-center gap-2 text-sm">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing RFP documents...
                      </div>
                    )}

                    {analysisError && (
                      <div className="flex items-center gap-2 text-sm text-red-500 bg-red-50 dark:bg-red-950 p-3 rounded">
                        <FiAlertCircle className="h-4 w-4" />
                        {analysisError}
                      </div>
                    )}

                    <Button
                      onClick={handleAnalyze}
                      disabled={uploadedFiles.length === 0 || isUploading || isAnalyzing}
                      className="w-full"
                    >
                      {isUploading || isAnalyzing ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <FiFileText className="mr-2 h-4 w-4" />
                          Analyze RFP
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>

                {/* Agent Status */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Agent Information</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-3">
                      <div className={`h-2 w-2 rounded-full ${isAnalyzing ? 'bg-blue-500 animate-pulse' : 'bg-green-500'}`} />
                      <span className="text-sm font-medium">RFP Analyzer Agent</span>
                      <span className="text-xs text-muted-foreground">{isAnalyzing ? 'Processing' : 'Ready'}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {currentView === 'results' && selectedAnalysis && (
              <div className="space-y-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-2xl font-bold mb-1">{selectedAnalysis.documentName}</h2>
                    <p className="text-sm text-muted-foreground flex items-center gap-2">
                      <FiCalendar className="h-3 w-3" />
                      Analyzed on {new Date(selectedAnalysis.analysisDate).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setChatOpen(!chatOpen)}>
                      <FiMessageSquare className="mr-2 h-4 w-4" />
                      Chat
                    </Button>
                    <Button variant="outline" size="sm" onClick={exportAnalysis}>
                      <FiDownload className="mr-2 h-4 w-4" />
                      Export
                    </Button>
                  </div>
                </div>

                <div className={`grid ${chatOpen ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'} gap-6`}>
                  <div className={chatOpen ? 'lg:col-span-2 space-y-6' : 'space-y-6'}>
                    {/* Recommendation Card */}
                    <Card className="border-2">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div>
                            <CardTitle className="flex items-center gap-3">
                              Recommendation
                              <Badge className={getDecisionBadgeColor(selectedAnalysis.result.recommendation.decision)}>
                                {selectedAnalysis.result.recommendation.decision}
                              </Badge>
                            </CardTitle>
                            <CardDescription>
                              Confidence Score: {selectedAnalysis.result.recommendation.confidenceScore}%
                            </CardDescription>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => copyToClipboard(JSON.stringify(selectedAnalysis.result.recommendation, null, 2))}
                          >
                            <FiCopy className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="mb-3">
                          <Progress value={selectedAnalysis.result.recommendation.confidenceScore} className="h-2" />
                        </div>
                        <div className="space-y-2">
                          <p className="text-sm font-medium mb-2">Key Reasoning:</p>
                          {Array.isArray(selectedAnalysis.result.recommendation.reasoning) &&
                            selectedAnalysis.result.recommendation.reasoning.map((reason, idx) => (
                              <div key={idx} className="flex items-start gap-2 text-sm">
                                {selectedAnalysis.result.recommendation.decision.toLowerCase().includes('no') ? (
                                  <FiXCircle className="h-4 w-4 text-red-500 mt-0.5 flex-shrink-0" />
                                ) : (
                                  <FiCheckCircle className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
                                )}
                                <span>{reason}</span>
                              </div>
                            ))}
                        </div>
                      </CardContent>
                    </Card>

                    {/* Executive Summary */}
                    <Card>
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <CardTitle>Executive Summary</CardTitle>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => copyToClipboard(selectedAnalysis.result.executiveSummary ?? '')}
                          >
                            <FiCopy className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent>
                        {renderMarkdown(selectedAnalysis.result.executiveSummary ?? '')}
                      </CardContent>
                    </Card>

                    {/* Timeline */}
                    <Card>
                      <CardHeader>
                        <CardTitle>Timeline</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div className="flex items-center gap-4">
                            <div className="flex-shrink-0 w-32 text-sm font-medium">Q&A Deadline</div>
                            <div className="flex-1 border-l-2 border-primary pl-4">
                              <p className="text-sm">{selectedAnalysis.result.timeline?.qaDeadline ?? 'N/A'}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="flex-shrink-0 w-32 text-sm font-medium">Submission Deadline</div>
                            <div className="flex-1 border-l-2 border-primary pl-4">
                              <p className="text-sm font-semibold">{selectedAnalysis.result.timeline?.submissionDeadline ?? 'N/A'}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="flex-shrink-0 w-32 text-sm font-medium">Decision Date</div>
                            <div className="flex-1 border-l-2 border-muted pl-4">
                              <p className="text-sm">{selectedAnalysis.result.timeline?.decisionDate ?? 'N/A'}</p>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* Evaluation Criteria */}
                    <Card>
                      <CardHeader>
                        <CardTitle>Evaluation Criteria</CardTitle>
                        <CardDescription>Weighted scoring and alignment analysis</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {Array.isArray(selectedAnalysis.result.evaluationCriteria) && selectedAnalysis.result.evaluationCriteria.length > 0 ? (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Criterion</TableHead>
                                <TableHead>Weight</TableHead>
                                <TableHead>Alignment Score</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {selectedAnalysis.result.evaluationCriteria.map((criterion, idx) => (
                                <TableRow key={idx}>
                                  <TableCell className="font-medium">{criterion.name}</TableCell>
                                  <TableCell>{criterion.weight}%</TableCell>
                                  <TableCell>
                                    <div className="flex items-center gap-2">
                                      <Badge className={getScoreBadgeColor(criterion.alignmentScore ?? 0)}>
                                        {criterion.alignmentScore}%
                                      </Badge>
                                      <Progress value={criterion.alignmentScore ?? 0} className="h-2 w-24" />
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        ) : (
                          <p className="text-sm text-muted-foreground">No evaluation criteria available</p>
                        )}
                      </CardContent>
                    </Card>

                    {/* Requirements */}
                    <Card>
                      <CardHeader>
                        <CardTitle>Requirements Analysis</CardTitle>
                        <CardDescription>Compliance and status breakdown</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {Array.isArray(selectedAnalysis.result.requirements) && selectedAnalysis.result.requirements.length > 0 ? (
                          <Accordion type="single" collapsible className="w-full">
                            {Object.entries(
                              selectedAnalysis.result.requirements.reduce((acc, req) => {
                                const cat = req.category ?? 'Other'
                                if (!acc[cat]) acc[cat] = []
                                acc[cat].push(req)
                                return acc
                              }, {} as Record<string, Requirement[]>)
                            ).map(([category, reqs]) => (
                              <AccordionItem key={category} value={category}>
                                <AccordionTrigger className="text-sm font-medium">
                                  {category} ({reqs.length})
                                </AccordionTrigger>
                                <AccordionContent>
                                  <div className="space-y-3">
                                    {reqs.map((req, idx) => (
                                      <div key={idx} className="flex items-start gap-3 p-3 bg-muted rounded-lg">
                                        {req.status?.toLowerCase() === 'compliant' ? (
                                          <FiCheckCircle className="h-5 w-5 text-green-500 mt-0.5 flex-shrink-0" />
                                        ) : req.status?.toLowerCase() === 'non-compliant' ? (
                                          <FiXCircle className="h-5 w-5 text-red-500 mt-0.5 flex-shrink-0" />
                                        ) : (
                                          <FiAlertCircle className="h-5 w-5 text-yellow-500 mt-0.5 flex-shrink-0" />
                                        )}
                                        <div className="flex-1">
                                          <p className="text-sm">{req.description}</p>
                                          <Badge variant="outline" className="mt-1 text-xs">
                                            {req.status}
                                          </Badge>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            ))}
                          </Accordion>
                        ) : (
                          <p className="text-sm text-muted-foreground">No requirements available</p>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  {/* Chat Panel */}
                  {chatOpen && (
                    <div className="lg:col-span-1">
                      <Card className="h-[600px] flex flex-col">
                        <CardHeader className="border-b border-border">
                          <div className="flex items-start justify-between">
                            <CardTitle className="text-base">Follow-up Questions</CardTitle>
                            <Button variant="ghost" size="sm" onClick={() => setChatOpen(false)}>
                              <FiX className="h-4 w-4" />
                            </Button>
                          </div>
                          <CardDescription>Ask questions about this analysis</CardDescription>
                        </CardHeader>
                        <CardContent className="flex-1 p-0 flex flex-col">
                          <ScrollArea className="flex-1 p-4">
                            <div className="space-y-4">
                              {chatMessages.length === 0 ? (
                                <p className="text-sm text-muted-foreground text-center py-8">
                                  Ask questions to get more insights about this RFP analysis
                                </p>
                              ) : (
                                chatMessages.map((msg, idx) => (
                                  <div
                                    key={idx}
                                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                  >
                                    <div
                                      className={`max-w-[85%] p-3 rounded-lg text-sm ${
                                        msg.role === 'user'
                                          ? 'bg-primary text-primary-foreground'
                                          : 'bg-muted'
                                      }`}
                                    >
                                      {msg.content}
                                    </div>
                                  </div>
                                ))
                              )}
                              {isChatting && (
                                <div className="flex justify-start">
                                  <div className="bg-muted p-3 rounded-lg">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  </div>
                                </div>
                              )}
                            </div>
                          </ScrollArea>
                          <div className="p-4 border-t border-border">
                            <div className="flex gap-2">
                              <Input
                                placeholder="Ask a question..."
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                onKeyPress={(e) => e.key === 'Enter' && handleChatSend()}
                                disabled={isChatting}
                              />
                              <Button onClick={handleChatSend} disabled={!chatInput.trim() || isChatting} size="sm">
                                <FiSend className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  )}
                </div>

                {/* Agent Status */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Agent Information</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-3">
                      <div className={`h-2 w-2 rounded-full ${isChatting ? 'bg-blue-500 animate-pulse' : 'bg-green-500'}`} />
                      <span className="text-sm font-medium">RFP Analyzer Agent</span>
                      <span className="text-xs text-muted-foreground">{isChatting ? 'Processing' : 'Active'}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}
