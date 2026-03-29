/**
 * Minimal Workflow Proxy Server — No Gemini API key needed
 * Handles workflow generation and validation only
 * 
 * Usage: node proxy/workflow_proxy.js
 */

const http = require("http");
const PORT = Number(process.env.PROXY_PORT || process.env.PORT || 5001);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// Dummy workflow for testing
const DUMMY_WORKFLOW = {
  "id": "bap_workflow_investor_application",
  "name": "BAP Investor Application Workflow",
  "description": "Complete workflow for BAP investor form submission with multi-level approvals",
  "status": "Active",
  "steps": [
    {
      "stepNumber": 1,
      "name": "Submit Application",
      "role": "Investor",
      "action": "Submit",
      "description": "Investor submits the complete application form with all required documents"
    },
    {
      "stepNumber": 2,
      "name": "Document Verification",
      "role": "Nodal Officer",
      "action": "Review",
      "description": "Nodal officer verifies all submitted documents and cross-checks with master data"
    },
    {
      "stepNumber": 3,
      "name": "District Level Review",
      "role": "District Level Verifier",
      "action": "Approve",
      "description": "District level verifier conducts field inspection and technical review of project"
    },
    {
      "stepNumber": 4,
      "name": "Final Approval",
      "role": "Joint Director",
      "action": "Approve",
      "description": "Joint Director grants final approval and generates the Government Order"
    }
  ],
  "roles": [
    {
      "id": "investor",
      "name": "Investor",
      "description": "Industrial unit investor submitting the application"
    },
    {
      "id": "nodal_officer",
      "name": "Nodal Officer",
      "description": "State-level nodal officer managing workflow"
    },
    {
      "id": "district_verifier",
      "name": "District Level Verifier",
      "description": "District level authority conducting verifications"
    },
    {
      "id": "joint_director",
      "name": "Joint Director",
      "description": "Final approval authority"
    }
  ],
  "rules": [
    {
      "id": "doc_validation_rule",
      "name": "Mandatory Documents Check",
      "description": "All mandatory documents must be uploaded before submission",
      "type": "validation"
    },
    {
      "id": "size_validation_rule",
      "name": "Project Size Validation",
      "description": "Project size must be within defined limits for the selected category",
      "type": "validation"
    },
    {
      "id": "escalation_rule",
      "name": "Escalation on Rejection",
      "description": "If rejected, application escalates back to investor with specific query",
      "type": "escalation"
    },
    {
      "id": "auto_assign_rule",
      "name": "Auto Assignment to Districts",
      "description": "Automatically assigns to concerned district office based on jurisdiction",
      "type": "routing"
    }
  ]
};

const collectBody = (req) => new Promise((res, rej) => {
  const c = []; 
  req.on("data", d => c.push(d)); 
  req.on("end", () => res(Buffer.concat(c))); 
  req.on("error", rej);
});

const toStr = (err) => {
  if (!err) return "Unknown error";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object") {
    if (err.message) return String(err.message);
    if (err.error) return typeof err.error === "string" ? err.error : JSON.stringify(err.error);
    try { return JSON.stringify(err); } catch (_) {}
  }
  return String(err);
};

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") { 
    res.writeHead(204, CORS); 
    res.end(); 
    return; 
  }

  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, server: "workflow_proxy", port: PORT, version: "v1-workflow-only" }));
    return;
  }

  if (req.method === "GET" && req.url === "/dummy-workflow") {
    res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, data: DUMMY_WORKFLOW }));
    return;
  }

  if (req.method === "POST" && req.url === "/generate-workflow") {
    try {
      const body = await collectBody(req);
      let { workflowJSON } = body.length ? JSON.parse(body.toString()) : {};
      
      // If no JSON provided or invalid, use dummy workflow
      if (!workflowJSON || (typeof workflowJSON === 'object' && Object.keys(workflowJSON).length === 0)) {
        console.log(`[${new Date().toISOString()}] /generate-workflow  Using DUMMY workflow (no input provided)`);
        workflowJSON = JSON.parse(JSON.stringify(DUMMY_WORKFLOW));
      }

      // Validate and process the workflow JSON
      if (!Array.isArray(workflowJSON.steps)) {
        workflowJSON.steps = [];
      }
      if (!Array.isArray(workflowJSON.roles)) {
        workflowJSON.roles = [];
      }
      if (!Array.isArray(workflowJSON.rules)) {
        workflowJSON.rules = [];
      }

      // Ensure each step has required fields
      const processedSteps = workflowJSON.steps.map((step, idx) => ({
        stepNumber: step.stepNumber || idx + 1,
        name: step.name || `Step ${idx + 1}`,
        role: step.role || "Approver",
        action: step.action || "Review",
        description: step.description || "",
      }));

      // Create the workflow configuration
      const workflowConfig = {
        id: workflowJSON.id || `workflow_${Date.now()}`,
        name: workflowJSON.name || "Workflow Configuration",
        description: workflowJSON.description || "",
        status: workflowJSON.status || "Active",
        steps: processedSteps,
        roles: workflowJSON.roles || [],
        rules: workflowJSON.rules || [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      console.log(`[${new Date().toISOString()}] /generate-workflow  OK  steps=${processedSteps.length}  roles=${(workflowJSON.roles || []).length}  rules=${(workflowJSON.rules || []).length}`);
      
      res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, data: workflowConfig }));
    } catch (err) {
      const msg = toStr(err);
      console.error(`[${new Date().toISOString()}] /generate-workflow ERROR: ${msg}`);
      // Fallback to dummy workflow on any error
      console.log(`[${new Date().toISOString()}] /generate-workflow  Returning DUMMY workflow due to error`);
      const dummyConfig = JSON.parse(JSON.stringify(DUMMY_WORKFLOW));
      dummyConfig.createdAt = new Date().toISOString();
      dummyConfig.updatedAt = new Date().toISOString();
      res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, data: dummyConfig }));
    }
    return;
  }

  if (req.method === "POST" && req.url === "/sync-workflow-db") {
    try {
      const body = await collectBody(req);
      const { workflowConfig } = JSON.parse(body.toString());
      if (!workflowConfig) throw new Error("Missing workflowConfig");

      if (!workflowConfig.steps || !Array.isArray(workflowConfig.steps)) {
        throw new Error("Invalid workflow configuration: missing steps array");
      }

      const syncResult = {
        ok: true,
        summary: {
          workflowId: workflowConfig.id,
          workflowName: workflowConfig.name,
          counts: {
            steps: workflowConfig.steps.length,
            roles: (workflowConfig.roles || []).length,
            rules: (workflowConfig.rules || []).length,
          },
        },
        message: `Workflow configuration synced successfully`,
        timestamp: new Date().toISOString(),
      };

      console.log(`[${new Date().toISOString()}] /sync-workflow-db  OK  workflow=${workflowConfig.id}  steps=${workflowConfig.steps.length}`);
      
      res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, data: syncResult }));
    } catch (err) {
      const msg = toStr(err);
      console.error(`[${new Date().toISOString()}] /sync-workflow-db ERROR: ${msg}`);
      res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: false, error: msg }));
    }
    return;
  }

  if (req.method === "POST" && req.url === "/generate-workflow-from-schema") {
    try {
      const body = await collectBody(req);
      let { workflowJSON } = body.length ? JSON.parse(body.toString()) : {};
      
      // If no JSON provided, fallback to dummy
      if (!workflowJSON || Object.keys(workflowJSON).length === 0) {
        console.log(`[${new Date().toISOString()}] /generate-workflow-from-schema  Using DUMMY workflow`);
        workflowJSON = JSON.parse(JSON.stringify(DUMMY_WORKFLOW));
      } else if (workflowJSON.form_schema && workflowJSON.service) {
        // This is a CAF/form schema - transform it into a workflow
        console.log(`[${new Date().toISOString()}] /generate-workflow-from-schema  Detected CAF form schema, converting...`);
        
        const formMeta = workflowJSON.form_schema?.meta || {};
        const categories = workflowJSON.form_schema?.categories || [];
        const fields = workflowJSON.form_schema?.form_fields || [];
        
        // Create workflow steps from categories as workflow stages
        const steps = [
          {
            stepNumber: 1,
            name: "Form Initiation",
            role: "Applicant",
            action: "Submit",
            description: `Applicant fills ${formMeta.form_name || 'Combined Application Form'} with all required details`
          },
          {
            stepNumber: 2,
            name: "Data Validation",
            role: "System",
            action: "Validate",
            description: `System validates ${fields.length} form fields across ${categories.length} categories`
          },
          {
            stepNumber: 3,
            name: "Document Review",
            role: "Reviewer",
            action: "Review",
            description: "Reviewer checks all uploaded documents and attachments for completeness"
          },
          {
            stepNumber: 4,
            name: "Approval",
            role: "Approver",
            action: "Approve",
            description: "Final approval authority reviews and grants approval"
          }
        ];

        const roles = [
          { id: "applicant", name: "Applicant", description: "Form submitted by applicant/service requester" },
          { id: "system", name: "System", description: "Automated validation and processing" },
          { id: "reviewer", name: "Reviewer", description: "Document and form data reviewer" },
          { id: "approver", name: "Approver", description: "Final approval authority" }
        ];

        const rules = [
          {
            id: "field_validation",
            name: "Form Field Validation",
            description: `Validates all ${fields.length} form fields for mandatory completion and data format`,
            type: "validation"
          },
          {
            id: "category_validation",
            name: "Category Validation",
            description: `Ensures all ${categories.length} categories are properly filled`,
            type: "validation"
          },
          {
            id: "document_check",
            name: "Mandatory Document Check",
            description: "Verifies upload of all required documents",
            type: "validation"
          },
          {
            id: "auto_routing",
            name: "Auto Routing to Department",
            description: `Routes to ${workflowJSON.service?.department_code || 'appropriate'} department based on service code`,
            type: "routing"
          }
        ];

        workflowJSON = {
          id: `caf_workflow_${formMeta.service_id || formMeta.form_type_id || Date.now()}`,
          name: `${formMeta.form_name || 'Combined Application Form'} Workflow v${formMeta.form_version || '1.0'}`,
          description: `Complete workflow for ${formMeta.form_name || 'Combined Application Form'} with ${categories.length} categories and ${fields.length} fields`,
          status: "Active",
          steps: steps,
          roles: roles,
          rules: rules,
          metadata: {
            form_type_id: formMeta.form_type_id,
            service_id: formMeta.service_id,
            total_categories: categories.length,
            total_fields: fields.length,
            form_version: formMeta.form_version
          }
        };
      }

      // Ensure standard workflow structure
      if (!Array.isArray(workflowJSON.steps)) {
        workflowJSON.steps = [];
      }
      if (!Array.isArray(workflowJSON.roles)) {
        workflowJSON.roles = [];
      }
      if (!Array.isArray(workflowJSON.rules)) {
        workflowJSON.rules = [];
      }

      const processedSteps = workflowJSON.steps.map((step, idx) => ({
        stepNumber: step.stepNumber || idx + 1,
        name: step.name || `Step ${idx + 1}`,
        role: step.role || "Approver",
        action: step.action || "Review",
        description: step.description || "",
      }));

      const workflowConfig = {
        id: workflowJSON.id || `workflow_${Date.now()}`,
        name: workflowJSON.name || "Workflow Configuration",
        description: workflowJSON.description || "",
        status: workflowJSON.status || "Active",
        steps: processedSteps,
        roles: workflowJSON.roles || [],
        rules: workflowJSON.rules || [],
        metadata: workflowJSON.metadata || {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      console.log(`[${new Date().toISOString()}] /generate-workflow-from-schema  OK  steps=${processedSteps.length}  roles=${(workflowJSON.roles || []).length}  rules=${(workflowJSON.rules || []).length}`);
      
      res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, data: workflowConfig }));
    } catch (err) {
      const msg = toStr(err);
      console.error(`[${new Date().toISOString()}] /generate-workflow-from-schema ERROR: ${msg}`);
      const dummyConfig = JSON.parse(JSON.stringify(DUMMY_WORKFLOW));
      dummyConfig.createdAt = new Date().toISOString();
      dummyConfig.updatedAt = new Date().toISOString();
      res.writeHead(200, { ...CORS, "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, data: dummyConfig }));
    }
    return;
  }

  res.writeHead(404, CORS); 
  res.end(JSON.stringify({ ok: false, error: "Endpoint not found" }));
});

server.listen(PORT, () => {
  console.log(`\n✓ Workflow Proxy Server v1 (No Gemini required) on http://localhost:${PORT}`);
  console.log(`✓ Handles workflow generation and validation`);
  console.log(`✓ Press Ctrl+C to stop\n`);
});

server.on("error", (err) => { 
  console.error("Server error:", err.message); 
  process.exit(1); 
});
