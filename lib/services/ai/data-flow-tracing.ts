// @ts-nocheck
/**
 * Data Flow Tracing System
 * 
 * Creates visual data flow diagrams showing how data flows through the system.
 * Enables compliance verification by tracing complete data lineage.
 * 
 * Requirement: 30.7 - Complete audit trail and data flow visualization
 */

import { BaseAIService } from './base-ai-service';
import { DataLink, AuditTrail } from './data-interconnection';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface DataFlowDiagram {
  transactionId: string;
  transactionType: string;
  timestamp: Date;
  nodes: FlowNode[];
  edges: FlowEdge[];
  complianceChecks: ComplianceCheck[];
  summary: FlowSummary;
}

export interface FlowNode {
  id: string;
  type: 'transaction' | 'entity' | 'account' | 'gst' | 'inventory' | 'payment';
  label: string;
  data: Record<string, any>;
  status: 'active' | 'completed' | 'pending' | 'error';
  timestamp: Date;
  metadata: Record<string, any>;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  type: 'data_flow' | 'update' | 'reference' | 'dependency';
  data: Record<string, any>;
  timestamp: Date;
}

export interface ComplianceCheck {
  checkType: 'gst' | 'tds' | 'inventory' | 'accounting' | 'audit_trail';
  status: 'passed' | 'failed' | 'warning';
  message: string;
  details: Record<string, any>;
  affectedNodes: string[];
}

export interface FlowSummary {
  totalNodes: number;
  totalEdges: number;
  entitiesAffected: number;
  modulesInvolved: string[];
  complianceStatus: 'compliant' | 'non_compliant' | 'partial';
  dataLineageComplete: boolean;
}

export interface DataLineage {
  entityId: string;
  entityType: string;
  origin: LineageNode;
  transformations: LineageTransformation[];
  currentState: LineageNode;
  fullPath: LineageNode[];
}

export interface LineageNode {
  id: string;
  type: string;
  timestamp: Date;
  data: Record<string, any>;
  operation: string;
}

export interface LineageTransformation {
  id: string;
  operation: string;
  timestamp: Date;
  input: Record<string, any>;
  output: Record<string, any>;
  performedBy: string;
}

export interface TraceQuery {
  transactionId?: string;
  entityType?: string;
  entityId?: string;
  startDate?: Date;
  endDate?: Date;
  includeRelated?: boolean;
  maxDepth?: number;
}

export interface TraceResult {
  query: TraceQuery;
  diagrams: DataFlowDiagram[];
  lineages: DataLineage[];
  totalTransactions: number;
  executionTime: number;
}

// ============================================================================
// Data Flow Tracing System
// ============================================================================

export class DataFlowTracing extends BaseAIService {
  private flowCache: Map<string, DataFlowDiagram>;
  private lineageCache: Map<string, DataLineage>;
  private maxCacheSize: number;

  constructor() {
    super('DataFlowTracing');
    this.flowCache = new Map();
    this.lineageCache = new Map();
    this.maxCacheSize = 1000;
  }

  /**
   * Initialize the data flow tracing system
   */
  async initialize(): Promise<void> {
    try {
      await this.loadCachedFlows();
      this.log('Data flow tracing system initialized');
    } catch (error) {
      this.handleError(error as Error, { context: 'initialize' });
      throw error;
    }
  }

  /**
   * Trace data flow for a transaction
   * Requirement 30.7 - Show how data flows through system
   */
  async traceDataFlow(transactionId: string): Promise<DataFlowDiagram> {
    try {
      // Check cache first
      const cached = this.flowCache.get(transactionId);
      if (cached) {
        this.log(`Returning cached flow diagram for transaction ${transactionId}`);
        return cached;
      }

      // Build flow diagram
      const diagram = await this.buildFlowDiagram(transactionId);

      // Cache the result
      this.cacheFlowDiagram(transactionId, diagram);

      this.log(`Data flow traced for transaction ${transactionId}: ${diagram.nodes.length} nodes, ${diagram.edges.length} edges`);
      return diagram;
    } catch (error) {
      this.handleError(error as Error, { context: 'traceDataFlow', transactionId });
      throw error;
    }
  }

  /**
   * Build a complete flow diagram for a transaction
   */
  private async buildFlowDiagram(transactionId: string): Promise<DataFlowDiagram> {
    const nodes: FlowNode[] = [];
    const edges: FlowEdge[] = [];
    const complianceChecks: ComplianceCheck[] = [];

    // Get transaction data
    const transaction = await this.getTransaction(transactionId);
    if (!transaction) {
      throw new Error(`Transaction ${transactionId} not found`);
    }

    // Create root node for transaction
    const rootNode: FlowNode = {
      id: transactionId,
      type: 'transaction',
      label: `${transaction.type} - ₹${transaction.amount}`,
      data: transaction,
      status: 'completed',
      timestamp: transaction.date,
      metadata: { isRoot: true }
    };
    nodes.push(rootNode);

    // Get all data links for this transaction
    const links = await this.getDataLinks(transactionId);

    // Build nodes and edges from links
    for (const link of links) {
      // Create target node
      const targetNode: FlowNode = {
        id: link.targetId,
        type: this.mapEntityTypeToNodeType(link.targetEntity),
        label: this.generateNodeLabel(link.targetEntity, link.targetId, link.metadata),
        data: link.metadata,
        status: 'completed',
        timestamp: link.createdAt,
        metadata: { linkType: link.linkType }
      };

      // Check if node already exists
      if (!nodes.find(n => n.id === targetNode.id)) {
        nodes.push(targetNode);
      }

      // Create edge
      const edge: FlowEdge = {
        id: link.id,
        source: link.sourceId,
        target: link.targetId,
        label: this.generateEdgeLabel(link.linkType),
        type: 'data_flow',
        data: link.metadata,
        timestamp: link.createdAt
      };
      edges.push(edge);
    }

    // Get audit trail
    const auditTrail = await this.getAuditTrail(transactionId);

    // Add compliance checks
    complianceChecks.push(...await this.performComplianceChecks(transaction, links, auditTrail));

    // Build summary
    const summary: FlowSummary = {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      entitiesAffected: new Set(nodes.map(n => n.type)).size,
      modulesInvolved: this.extractModules(nodes),
      complianceStatus: this.determineComplianceStatus(complianceChecks),
      dataLineageComplete: this.verifyDataLineageComplete(nodes, edges)
    };

    return {
      transactionId,
      transactionType: transaction.type,
      timestamp: transaction.date,
      nodes,
      edges,
      complianceChecks,
      summary
    };
  }

  /**
   * Trace data lineage for an entity
   */
  async traceDataLineage(entityType: string, entityId: string): Promise<DataLineage> {
    try {
      const cacheKey = `${entityType}:${entityId}`;
      
      // Check cache
      const cached = this.lineageCache.get(cacheKey);
      if (cached) {
        return cached;
      }

      // Build lineage
      const lineage = await this.buildDataLineage(entityType, entityId);

      // Cache result
      this.cacheLineage(cacheKey, lineage);

      this.log(`Data lineage traced for ${entityType}:${entityId}: ${lineage.transformations.length} transformations`);
      return lineage;
    } catch (error) {
      this.handleError(error as Error, { context: 'traceDataLineage', entityType, entityId });
      throw error;
    }
  }

  /**
   * Build data lineage for an entity
   */
  private async buildDataLineage(entityType: string, entityId: string): Promise<DataLineage> {
    const transformations: LineageTransformation[] = [];
    const fullPath: LineageNode[] = [];

    // Get entity creation event
    const origin = await this.getEntityOrigin(entityType, entityId);
    fullPath.push(origin);

    // Get all transformations
    const auditEntries = await this.getEntityAuditTrail(entityType, entityId);
    
    for (const entry of auditEntries) {
      if (entry.operation === 'update') {
        const transformation: LineageTransformation = {
          id: entry.id,
          operation: entry.operation,
          timestamp: entry.timestamp,
          input: entry.previousValues,
          output: entry.changes,
          performedBy: entry.userName
        };
        transformations.push(transformation);

        // Add to path
        fullPath.push({
          id: entry.id,
          type: entityType,
          timestamp: entry.timestamp,
          data: entry.changes,
          operation: entry.operation
        });
      }
    }

    // Get current state
    const currentState = await this.getEntityCurrentState(entityType, entityId);

    return {
      entityId,
      entityType,
      origin,
      transformations,
      currentState,
      fullPath
    };
  }

  /**
   * Execute a trace query
   */
  async executeTraceQuery(query: TraceQuery): Promise<TraceResult> {
    const startTime = Date.now();
    const diagrams: DataFlowDiagram[] = [];
    const lineages: DataLineage[] = [];

    try {
      // Get transactions matching query
      const transactions = await this.findTransactions(query);

      // Build diagrams for each transaction
      for (const transaction of transactions) {
        const diagram = await this.traceDataFlow(transaction.id);
        diagrams.push(diagram);

        // If includeRelated is true, also trace lineages
        if (query.includeRelated) {
          for (const node of diagram.nodes) {
            if (node.type !== 'transaction') {
              const lineage = await this.traceDataLineage(node.type, node.id);
              lineages.push(lineage);
            }
          }
        }
      }

      const executionTime = Date.now() - startTime;

      this.log(`Trace query executed: ${diagrams.length} diagrams, ${lineages.length} lineages in ${executionTime}ms`);

      return {
        query,
        diagrams,
        lineages,
        totalTransactions: transactions.length,
        executionTime
      };
    } catch (error) {
      this.handleError(error as Error, { context: 'executeTraceQuery', query });
      throw error;
    }
  }

  /**
   * Generate visual representation of data flow
   */
  async generateVisualDiagram(transactionId: string, format: 'mermaid' | 'graphviz' | 'json'): Promise<string> {
    try {
      const diagram = await this.traceDataFlow(transactionId);

      switch (format) {
        case 'mermaid':
          return this.generateMermaidDiagram(diagram);
        case 'graphviz':
          return this.generateGraphvizDiagram(diagram);
        case 'json':
          return JSON.stringify(diagram, null, 2);
        default:
          throw new Error(`Unsupported format: ${format}`);
      }
    } catch (error) {
      this.handleError(error as Error, { context: 'generateVisualDiagram', transactionId, format });
      throw error;
    }
  }

  /**
   * Generate Mermaid diagram syntax
   */
  private generateMermaidDiagram(diagram: DataFlowDiagram): string {
    let mermaid = 'graph TD\n';

    // Add nodes
    for (const node of diagram.nodes) {
      const shape = this.getMermaidNodeShape(node.type);
      mermaid += `  ${node.id}${shape[0]}"${node.label}"${shape[1]}\n`;
    }

    // Add edges
    for (const edge of diagram.edges) {
      mermaid += `  ${edge.source} -->|"${edge.label}"| ${edge.target}\n`;
    }

    // Add styling
    mermaid += '\n  classDef transaction fill:#e1f5ff,stroke:#01579b\n';
    mermaid += '  classDef entity fill:#f3e5f5,stroke:#4a148c\n';
    mermaid += '  classDef account fill:#e8f5e9,stroke:#1b5e20\n';
    mermaid += '  classDef gst fill:#fff3e0,stroke:#e65100\n';

    // Apply styles
    for (const node of diagram.nodes) {
      mermaid += `  class ${node.id} ${node.type}\n`;
    }

    return mermaid;
  }

  /**
   * Generate Graphviz DOT diagram syntax
   */
  private generateGraphvizDiagram(diagram: DataFlowDiagram): string {
    let dot = 'digraph DataFlow {\n';
    dot += '  rankdir=LR;\n';
    dot += '  node [shape=box, style=rounded];\n\n';

    // Add nodes
    for (const node of diagram.nodes) {
      const color = this.getGraphvizNodeColor(node.type);
      dot += `  "${node.id}" [label="${node.label}", fillcolor="${color}", style=filled];\n`;
    }

    dot += '\n';

    // Add edges
    for (const edge of diagram.edges) {
      dot += `  "${edge.source}" -> "${edge.target}" [label="${edge.label}"];\n`;
    }

    dot += '}\n';
    return dot;
  }

  /**
   * Get Mermaid node shape based on type
   */
  private getMermaidNodeShape(type: string): [string, string] {
    switch (type) {
      case 'transaction':
        return ['[', ']'];
      case 'entity':
        return ['(', ')'];
      case 'account':
        return ['[[', ']]'];
      case 'gst':
        return ['{', '}'];
      default:
        return ['[', ']'];
    }
  }

  /**
   * Get Graphviz node color based on type
   */
  private getGraphvizNodeColor(type: string): string {
    switch (type) {
      case 'transaction':
        return '#e1f5ff';
      case 'entity':
        return '#f3e5f5';
      case 'account':
        return '#e8f5e9';
      case 'gst':
        return '#fff3e0';
      case 'inventory':
        return '#fce4ec';
      case 'payment':
        return '#e0f2f1';
      default:
        return '#f5f5f5';
    }
  }

  /**
   * Perform compliance checks on data flow
   */
  private async performComplianceChecks(
    transaction: any,
    links: DataLink[],
    auditTrail: AuditTrail[]
  ): Promise<ComplianceCheck[]> {
    const checks: ComplianceCheck[] = [];

    // Check 1: GST compliance
    if (transaction.gstDetails) {
      const gstCheck = this.checkGSTCompliance(transaction, links);
      checks.push(gstCheck);
    }

    // Check 2: Inventory accounting
    if (transaction.type === 'sale' || transaction.type === 'purchase') {
      const inventoryCheck = this.checkInventoryAccounting(transaction, links);
      checks.push(inventoryCheck);
    }

    // Check 3: Audit trail completeness
    const auditCheck = this.checkAuditTrailCompleteness(transaction, auditTrail);
    checks.push(auditCheck);

    // Check 4: TDS compliance
    if (transaction.metadata?.tdsAmount) {
      const tdsCheck = this.checkTDSCompliance(transaction, links);
      checks.push(tdsCheck);
    }

    return checks;
  }

  /**
   * Check GST compliance
   */
  private checkGSTCompliance(transaction: any, links: DataLink[]): ComplianceCheck {
    const gstLinks = links.filter(l => l.targetEntity === 'gst_record');
    const hasGSTRecord = gstLinks.length > 0;
    const gstCalculationCorrect = this.verifyGSTCalculation(transaction);

    return {
      checkType: 'gst',
      status: hasGSTRecord && gstCalculationCorrect ? 'passed' : 'failed',
      message: hasGSTRecord && gstCalculationCorrect 
        ? 'GST compliance verified' 
        : 'GST compliance issues detected',
      details: {
        hasGSTRecord,
        gstCalculationCorrect,
        gstin: transaction.gstDetails?.gstin,
        taxAmount: transaction.gstDetails?.cgst + transaction.gstDetails?.sgst + transaction.gstDetails?.igst
      },
      affectedNodes: gstLinks.map(l => l.targetId)
    };
  }

  /**
   * Check inventory accounting
   */
  private checkInventoryAccounting(transaction: any, links: DataLink[]): ComplianceCheck {
    const inventoryLinks = links.filter(l => l.targetEntity === 'inventory' || l.targetEntity === 'product');
    const accountLinks = links.filter(l => l.targetEntity === 'account');
    
    const hasInventoryUpdate = inventoryLinks.length > 0;
    const hasAccountingEntry = accountLinks.length > 0;

    return {
      checkType: 'inventory',
      status: hasInventoryUpdate && hasAccountingEntry ? 'passed' : 'warning',
      message: hasInventoryUpdate && hasAccountingEntry
        ? 'Inventory accounting verified'
        : 'Inventory accounting may be incomplete',
      details: {
        hasInventoryUpdate,
        hasAccountingEntry,
        productsAffected: inventoryLinks.length
      },
      affectedNodes: [...inventoryLinks, ...accountLinks].map(l => l.targetId)
    };
  }

  /**
   * Check audit trail completeness
   */
  private checkAuditTrailCompleteness(transaction: any, auditTrail: AuditTrail[]): ComplianceCheck {
    const hasAuditEntry = auditTrail.length > 0;
    const hasUserInfo = auditTrail.every(a => a.userId && a.userName);
    const hasTimestamp = auditTrail.every(a => a.timestamp);

    return {
      checkType: 'audit_trail',
      status: hasAuditEntry && hasUserInfo && hasTimestamp ? 'passed' : 'failed',
      message: hasAuditEntry && hasUserInfo && hasTimestamp
        ? 'Audit trail complete'
        : 'Audit trail incomplete',
      details: {
        hasAuditEntry,
        hasUserInfo,
        hasTimestamp,
        entriesCount: auditTrail.length
      },
      affectedNodes: [transaction.id]
    };
  }

  /**
   * Check TDS compliance
   */
  private checkTDSCompliance(transaction: any, links: DataLink[]): ComplianceCheck {
    const tdsLinks = links.filter(l => l.targetEntity === 'tds_record');
    const hasTDSRecord = tdsLinks.length > 0;
    const tdsAmountCorrect = this.verifyTDSCalculation(transaction);

    return {
      checkType: 'tds',
      status: hasTDSRecord && tdsAmountCorrect ? 'passed' : 'failed',
      message: hasTDSRecord && tdsAmountCorrect
        ? 'TDS compliance verified'
        : 'TDS compliance issues detected',
      details: {
        hasTDSRecord,
        tdsAmountCorrect,
        tdsAmount: transaction.metadata?.tdsAmount,
        section: transaction.metadata?.tdsSection
      },
      affectedNodes: tdsLinks.map(l => l.targetId)
    };
  }

  /**
   * Verify GST calculation
   */
  private verifyGSTCalculation(transaction: any): boolean {
    if (!transaction.gstDetails) return true;
    
    const { taxableValue, cgst, sgst, igst } = transaction.gstDetails;
    const totalTax = cgst + sgst + igst;
    
    // Basic validation - actual implementation would be more complex
    return totalTax > 0 && taxableValue > 0;
  }

  /**
   * Verify TDS calculation
   */
  private verifyTDSCalculation(transaction: any): boolean {
    const tdsAmount = transaction.metadata?.tdsAmount || 0;
    return tdsAmount >= 0 && tdsAmount <= transaction.amount;
  }

  /**
   * Map entity type to node type
   */
  private mapEntityTypeToNodeType(entityType: string): FlowNode['type'] {
    const mapping: Record<string, FlowNode['type']> = {
      'customer': 'entity',
      'supplier': 'entity',
      'product': 'entity',
      'employee': 'entity',
      'inventory': 'inventory',
      'account': 'account',
      'revenue_account': 'account',
      'expense_account': 'account',
      'bank_account': 'account',
      'gst_record': 'gst',
      'payment': 'payment',
      'invoice': 'entity',
      'tds_record': 'entity',
      'pf_esi_record': 'entity'
    };

    return mapping[entityType] || 'entity';
  }

  /**
   * Generate node label
   */
  private generateNodeLabel(entityType: string, entityId: string, metadata: Record<string, any>): string {
    switch (entityType) {
      case 'customer':
      case 'supplier':
        return `${entityType}: ${entityId}`;
      case 'product':
        return `Product: ${entityId}`;
      case 'account':
        return `Account: ${metadata.accountType || entityId}`;
      case 'gst_record':
        return `GST: ₹${metadata.cgst + metadata.sgst + metadata.igst}`;
      case 'payment':
        return `Payment: ₹${metadata.amount}`;
      default:
        return `${entityType}: ${entityId}`;
    }
  }

  /**
   * Generate edge label
   */
  private generateEdgeLabel(linkType: string): string {
    const labels: Record<string, string> = {
      'transaction_customer': 'Customer',
      'transaction_supplier': 'Supplier',
      'transaction_product': 'Product',
      'inventory_reduction': 'Reduces',
      'inventory_addition': 'Increases',
      'revenue_entry': 'Revenue',
      'expense_entry': 'Expense',
      'gst_liability': 'GST Liability',
      'gst_credit': 'GST Credit',
      'transaction_payment': 'Payment',
      'tds_deduction': 'TDS',
      'pf_esi_contribution': 'PF/ESI'
    };

    return labels[linkType] || linkType;
  }

  /**
   * Extract modules from nodes
   */
  private extractModules(nodes: FlowNode[]): string[] {
    const modules = new Set<string>();
    
    for (const node of nodes) {
      switch (node.type) {
        case 'inventory':
          modules.add('Inventory');
          break;
        case 'account':
          modules.add('Accounts');
          break;
        case 'gst':
          modules.add('GST');
          break;
        case 'payment':
          modules.add('Payments');
          break;
        case 'entity':
          if (node.id.includes('customer')) modules.add('Sales');
          if (node.id.includes('supplier')) modules.add('Purchase');
          break;
      }
    }

    return Array.from(modules);
  }

  /**
   * Determine overall compliance status
   */
  private determineComplianceStatus(checks: ComplianceCheck[]): FlowSummary['complianceStatus'] {
    if (checks.length === 0) return 'compliant';
    
    const failed = checks.filter(c => c.status === 'failed').length;
    const warnings = checks.filter(c => c.status === 'warning').length;

    if (failed > 0) return 'non_compliant';
    if (warnings > 0) return 'partial';
    return 'compliant';
  }

  /**
   * Verify data lineage is complete
   */
  private verifyDataLineageComplete(nodes: FlowNode[], edges: FlowEdge[]): boolean {
    // Check if all nodes are connected
    const connectedNodes = new Set<string>();
    
    for (const edge of edges) {
      connectedNodes.add(edge.source);
      connectedNodes.add(edge.target);
    }

    return nodes.every(n => connectedNodes.has(n.id));
  }

  /**
   * Cache flow diagram
   */
  private cacheFlowDiagram(transactionId: string, diagram: DataFlowDiagram): void {
    this.flowCache.set(transactionId, diagram);
    
    // Trim cache if needed
    if (this.flowCache.size > this.maxCacheSize) {
      const firstKey = this.flowCache.keys().next().value;
      this.flowCache.delete(firstKey);
    }
  }

  /**
   * Cache lineage
   */
  private cacheLineage(key: string, lineage: DataLineage): void {
    this.lineageCache.set(key, lineage);
    
    // Trim cache if needed
    if (this.lineageCache.size > this.maxCacheSize) {
      const firstKey = this.lineageCache.keys().next().value;
      this.lineageCache.delete(firstKey);
    }
  }

  /**
   * Get transaction data (placeholder)
   */
  private async getTransaction(transactionId: string): Promise<any> {
    // Implementation would fetch from database
    return {
      id: transactionId,
      type: 'sale',
      date: new Date(),
      amount: 10000,
      customerId: 'cust_001',
      productIds: ['prod_001'],
      gstDetails: {
        gstin: '27AABCU9603R1ZM',
        hsnCode: '1001',
        taxableValue: 8475,
        cgst: 762.75,
        sgst: 762.75,
        igst: 0,
        cess: 0,
        placeOfSupply: 'Maharashtra'
      },
      metadata: {}
    };
  }

  /**
   * Get data links (placeholder)
   */
  private async getDataLinks(transactionId: string): Promise<DataLink[]> {
    // Implementation would fetch from database
    return [];
  }

  /**
   * Get audit trail (placeholder)
   */
  private async getAuditTrail(transactionId: string): Promise<AuditTrail[]> {
    // Implementation would fetch from database
    return [];
  }

  /**
   * Get entity origin (placeholder)
   */
  private async getEntityOrigin(entityType: string, entityId: string): Promise<LineageNode> {
    return {
      id: entityId,
      type: entityType,
      timestamp: new Date(),
      data: {},
      operation: 'create'
    };
  }

  /**
   * Get entity audit trail (placeholder)
   */
  private async getEntityAuditTrail(entityType: string, entityId: string): Promise<AuditTrail[]> {
    return [];
  }

  /**
   * Get entity current state (placeholder)
   */
  private async getEntityCurrentState(entityType: string, entityId: string): Promise<LineageNode> {
    return {
      id: entityId,
      type: entityType,
      timestamp: new Date(),
      data: {},
      operation: 'current'
    };
  }

  /**
   * Find transactions matching query (placeholder)
   */
  private async findTransactions(query: TraceQuery): Promise<any[]> {
    // Implementation would query database
    return [];
  }

  /**
   * Load cached flows (placeholder)
   */
  private async loadCachedFlows(): Promise<void> {
    this.log('Loading cached flow diagrams...');
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    this.flowCache.clear();
    this.lineageCache.clear();
    this.log('Data flow tracing system cleaned up');
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const dataFlowTracing = new DataFlowTracing();
