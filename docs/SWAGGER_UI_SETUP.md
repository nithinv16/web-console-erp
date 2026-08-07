# Swagger UI Setup Guide

This guide explains how to set up and use Swagger UI to interactively explore and test the DukaaOn ERP API.

## What is Swagger UI?

Swagger UI is an interactive documentation tool that allows you to:
- Browse all API endpoints
- View request/response schemas
- Test API calls directly from the browser
- See example requests and responses
- Understand authentication requirements

## Quick Setup

### Option 1: Using NPM (Recommended)

```bash
# Install swagger-ui-serve globally
npm install -g swagger-ui-serve

# Navigate to your project directory
cd /path/to/erp-system

# Serve the OpenAPI specification
swagger-ui-serve docs/openapi.yaml
```

Then open http://localhost:8080 in your browser.

### Option 2: Using Docker

```bash
# Pull the Swagger UI image
docker pull swaggerapi/swagger-ui

# Run Swagger UI with your OpenAPI spec
docker run -p 8080:8080 \
  -e SWAGGER_JSON=/docs/openapi.yaml \
  -v $(pwd)/docs:/docs \
  swaggerapi/swagger-ui
```

Then open http://localhost:8080 in your browser.

### Option 3: Using Next.js Integration

Add Swagger UI to your Next.js application:

```bash
# Install dependencies
npm install swagger-ui-react swagger-ui-dist
```

Create `app/api-docs/page.tsx`:

```typescript
'use client'

import SwaggerUI from 'swagger-ui-react'
import 'swagger-ui-react/swagger-ui.css'

export default function ApiDocsPage() {
  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold mb-6">API Documentation</h1>
      <SwaggerUI url="/docs/openapi.yaml" />
    </div>
  )
}
```

Then visit http://localhost:3000/api-docs

### Option 4: Online Swagger Editor

1. Go to https://editor.swagger.io
2. Click **File** > **Import file**
3. Select `docs/openapi.yaml`
4. View and test the API

## Using Swagger UI

### 1. Browse Endpoints

- Endpoints are organized by tags (Products, Orders, Inventory, etc.)
- Click on a tag to expand and see all endpoints
- Click on an endpoint to see details

### 2. View Endpoint Details

Each endpoint shows:
- HTTP method (GET, POST, PUT, DELETE)
- Path and parameters
- Request body schema
- Response schemas
- Example values

### 3. Test Endpoints

To test an endpoint:

1. Click **Try it out**
2. Fill in required parameters
3. Add authentication token (see below)
4. Click **Execute**
5. View the response

### 4. Authentication

Before testing endpoints, you need to authenticate:

#### Step 1: Get Session Token

Authenticate using Supabase:

```typescript
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
)

const { data } = await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'password'
})

console.log('Token:', data.session.access_token)
```

#### Step 2: Add Token to Swagger UI

1. Click the **Authorize** button (lock icon)
2. Enter your token in the format: `Bearer YOUR_TOKEN_HERE`
3. Click **Authorize**
4. Click **Close**

Now all requests will include your authentication token.

## Configuration

### Custom Server URL

To test against a different server:

1. Click the **Servers** dropdown
2. Select your desired server:
   - Production: `https://api.dukaon.com/v1`
   - Staging: `https://staging-api.dukaon.com/v1`
   - Local: `http://localhost:3000/api/v1`

### Request Customization

You can customize requests:
- Modify parameter values
- Edit request body JSON
- Add custom headers
- Change content type

## Examples

### Example 1: List Products

1. Expand **Products** tag
2. Click on `GET /products`
3. Click **Try it out**
4. Set parameters:
   - `status`: `active`
   - `limit`: `10`
5. Click **Execute**
6. View response

### Example 2: Create Product

1. Expand **Products** tag
2. Click on `POST /products`
3. Click **Try it out**
4. Edit request body:
```json
{
  "sku": "TEST-001",
  "name": "Test Product",
  "unit_of_measure": "pcs",
  "cost_price": 100.00,
  "selling_price": 150.00,
  "tax_rate": 18.00,
  "status": "active"
}
```
5. Click **Execute**
6. View response

### Example 3: Create Sales Order

1. Expand **Orders** tag
2. Click on `POST /orders`
3. Click **Try it out**
4. Edit request body with customer and product IDs
5. Click **Execute**
6. View response

## Troubleshooting

### Issue: 401 Unauthorized

**Cause:** Missing or invalid authentication token

**Solution:**
1. Get a fresh session token
2. Click **Authorize**
3. Enter token in format: `Bearer YOUR_TOKEN`
4. Try request again

### Issue: CORS Error

**Cause:** Browser blocking cross-origin requests

**Solution:**
1. Use the same domain for Swagger UI and API
2. Or configure CORS in your API
3. Or use a browser extension to disable CORS (development only)

### Issue: 404 Not Found

**Cause:** Incorrect server URL

**Solution:**
1. Check the **Servers** dropdown
2. Select correct server
3. Verify API is running

### Issue: Cannot Load OpenAPI Spec

**Cause:** File path incorrect or file not accessible

**Solution:**
1. Verify `docs/openapi.yaml` exists
2. Check file permissions
3. Ensure file is valid YAML
4. Use absolute path if needed

## Advanced Features

### Request Snippets

Swagger UI can generate code snippets:

1. Execute a request
2. Look for **Code** or **Snippets** section
3. Select your language
4. Copy the generated code

### Schema Exploration

View detailed schemas:

1. Scroll to **Schemas** section at bottom
2. Click on a schema name
3. View all properties and types
4. See example values

### Download OpenAPI Spec

Download the specification:

1. Click **Download** button
2. Choose format (YAML or JSON)
3. Save file

## Integration with Development

### VS Code Extension

Install Swagger Viewer extension:

1. Open VS Code
2. Install "Swagger Viewer" extension
3. Open `docs/openapi.yaml`
4. Press `Shift+Alt+P`
5. Select "Preview Swagger"

### Postman Integration

Import into Postman:

1. Open Postman
2. Click **Import**
3. Select `docs/openapi.yaml`
4. Collection is created automatically

### API Testing

Use Swagger UI for testing:

1. Test all endpoints manually
2. Verify request/response formats
3. Check error handling
4. Validate authentication
5. Test edge cases

## Best Practices

### 1. Keep Spec Updated

Always update `openapi.yaml` when:
- Adding new endpoints
- Changing request/response formats
- Modifying authentication
- Updating error codes

### 2. Use Examples

Provide realistic examples:
- Use actual data formats
- Include all required fields
- Show common use cases
- Document edge cases

### 3. Document Errors

Document all error responses:
- HTTP status codes
- Error message formats
- Error codes
- Resolution steps

### 4. Test Regularly

Test API documentation:
- Verify all endpoints work
- Check authentication
- Test error scenarios
- Validate examples

## Resources

### Official Documentation

- **Swagger UI:** https://swagger.io/tools/swagger-ui/
- **OpenAPI Spec:** https://swagger.io/specification/
- **Swagger Editor:** https://editor.swagger.io

### Tutorials

- **Getting Started:** https://swagger.io/docs/open-source-tools/swagger-ui/usage/installation/
- **Configuration:** https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/
- **Customization:** https://swagger.io/docs/open-source-tools/swagger-ui/customization/overview/

### Tools

- **Swagger UI:** Interactive API documentation
- **Swagger Editor:** Edit and validate OpenAPI specs
- **Swagger Codegen:** Generate client SDKs
- **Swagger Inspector:** Test and document APIs

## Support

For Swagger UI issues:

- **Email:** api-support@dukaon.com
- **Documentation:** https://docs.dukaon.com/api
- **Swagger Support:** https://swagger.io/support/

## Next Steps

1. Set up Swagger UI using one of the methods above
2. Authenticate with your session token
3. Explore available endpoints
4. Test API calls
5. Review request/response formats
6. Integrate with your application

For more information, see:
- [API Documentation](./API_DOCUMENTATION.md)
- [Authentication Guide](./API_AUTHENTICATION_GUIDE.md)
- [Code Examples](./API_CODE_EXAMPLES.md)

---

**Last Updated:** January 15, 2024

**Swagger UI Version:** Latest

**OpenAPI Version:** 3.0.3
