# API Code Examples

This document provides comprehensive code examples for integrating with the DukaaOn ERP API across different programming languages and frameworks.

## Table of Contents

1. [JavaScript/TypeScript](#javascripttypescript)
2. [Python](#python)
3. [PHP](#php)
4. [Java](#java)
5. [C#/.NET](#cnet)
6. [Ruby](#ruby)
7. [Go](#go)
8. [cURL](#curl)

---

## JavaScript/TypeScript

### Setup

```bash
npm install @supabase/supabase-js axios
```

### Authentication

```typescript
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
)

// Sign in
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'password'
})

if (error) {
  console.error('Authentication failed:', error.message)
} else {
  console.log('Authenticated successfully')
}
```

### List Products

```typescript
async function listProducts() {
  const response = await fetch('/api/v1/products?limit=50&status=active', {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include'
  })

  const data = await response.json()

  if (data.success) {
    console.log(`Found ${data.data.length} products`)
    return data.data
  } else {
    throw new Error(data.error)
  }
}
```

### Create Product

```typescript
interface ProductInput {
  sku: string
  name: string
  unit_of_measure: string
  cost_price?: number
  selling_price?: number
  tax_rate?: number
  status?: 'active' | 'inactive' | 'discontinued'
}

async function createProduct(product: ProductInput) {
  const response = await fetch('/api/v1/products', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(product)
  })

  const data = await response.json()

  if (data.success) {
    console.log('Product created:', data.data.id)
    return data.data
  } else {
    throw new Error(data.error)
  }
}

// Usage
const newProduct = await createProduct({
  sku: 'LAPTOP-001',
  name: 'Dell Latitude 5420',
  unit_of_measure: 'pcs',
  cost_price: 45000.00,
  selling_price: 55000.00,
  tax_rate: 18.00,
  status: 'active'
})
```

### Create Sales Order

```typescript
interface SalesOrderInput {
  customer_id: string
  warehouse_id: string
  order_date: string
  delivery_date?: string
  shipping_address: {
    street: string
    city: string
    state: string
    postal_code: string
    country: string
  }
  items: Array<{
    product_id: string
    quantity: number
    unit_price: number
    tax_rate: number
    discount_percentage?: number
  }>
  notes?: string
}

async function createSalesOrder(order: SalesOrderInput) {
  const response = await fetch('/api/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(order)
  })

  const data = await response.json()

  if (data.success) {
    console.log('Order created:', data.data.so_number)
    return data.data
  } else {
    throw new Error(data.error)
  }
}

// Usage
const newOrder = await createSalesOrder({
  customer_id: 'customer-uuid',
  warehouse_id: 'warehouse-uuid',
  order_date: '2024-01-15',
  delivery_date: '2024-01-20',
  shipping_address: {
    street: '123 Main St',
    city: 'Mumbai',
    state: 'Maharashtra',
    postal_code: '400001',
    country: 'India'
  },
  items: [
    {
      product_id: 'product-uuid',
      quantity: 2,
      unit_price: 55000.00,
      tax_rate: 18.00
    }
  ]
})
```

### Transfer Inventory

```typescript
interface InventoryTransfer {
  product_id: string
  from_warehouse_id: string
  to_warehouse_id: string
  quantity: number
  notes?: string
  batch_number?: string
}

async function transferInventory(transfer: InventoryTransfer) {
  const response = await fetch('/api/v1/inventory/transfer', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(transfer)
  })

  const data = await response.json()

  if (data.success) {
    console.log('Inventory transferred successfully')
    return data.data
  } else {
    throw new Error(data.error)
  }
}
```

### Error Handling

```typescript
async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  try {
    const response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })

    const data = await response.json()

    if (!response.ok) {
      if (response.status === 401) {
        // Handle authentication error
        throw new Error('Authentication required')
      } else if (response.status === 403) {
        // Handle authorization error
        throw new Error('Insufficient permissions')
      } else if (response.status === 429) {
        // Handle rate limit
        const resetTime = response.headers.get('X-RateLimit-Reset')
        throw new Error(`Rate limit exceeded. Reset at ${resetTime}`)
      }
      
      throw new Error(data.error || 'API request failed')
    }

    return data.data
  } catch (error) {
    console.error('API Error:', error)
    throw error
  }
}

// Usage
try {
  const products = await apiRequest<Product[]>('/api/v1/products')
  console.log('Products:', products)
} catch (error) {
  console.error('Failed to fetch products:', error.message)
}
```

---

## Python

### Setup

```bash
pip install requests python-dotenv
```

### Authentication & API Client

```python
import requests
import os
from typing import Dict, List, Optional
from dotenv import load_dotenv

load_dotenv()

class DukaaOnAPI:
    def __init__(self, base_url: str, session_token: str):
        self.base_url = base_url
        self.session = requests.Session()
        self.session.headers.update({
            'Content-Type': 'application/json',
            'Authorization': f'Bearer {session_token}'
        })
    
    def _request(self, method: str, endpoint: str, **kwargs) -> Dict:
        url = f"{self.base_url}{endpoint}"
        response = self.session.request(method, url, **kwargs)
        
        if response.status_code == 401:
            raise Exception('Authentication required')
        elif response.status_code == 403:
            raise Exception('Insufficient permissions')
        elif response.status_code == 429:
            raise Exception('Rate limit exceeded')
        
        response.raise_for_status()
        data = response.json()
        
        if not data.get('success'):
            raise Exception(data.get('error', 'API request failed'))
        
        return data.get('data')
    
    def get(self, endpoint: str, params: Optional[Dict] = None) -> Dict:
        return self._request('GET', endpoint, params=params)
    
    def post(self, endpoint: str, data: Dict) -> Dict:
        return self._request('POST', endpoint, json=data)
    
    def put(self, endpoint: str, data: Dict) -> Dict:
        return self._request('PUT', endpoint, json=data)
    
    def delete(self, endpoint: str) -> Dict:
        return self._request('DELETE', endpoint)

# Initialize API client
api = DukaaOnAPI(
    base_url='https://api.dukaon.com/v1',
    session_token=os.getenv('SESSION_TOKEN')
)
```

### List Products

```python
def list_products(status: str = 'active', limit: int = 50) -> List[Dict]:
    """List products with optional filtering"""
    params = {
        'status': status,
        'limit': limit
    }
    
    products = api.get('/products', params=params)
    print(f"Found {len(products)} products")
    return products

# Usage
products = list_products(status='active', limit=100)
for product in products:
    print(f"{product['sku']}: {product['name']}")
```

### Create Product

```python
def create_product(product_data: Dict) -> Dict:
    """Create a new product"""
    required_fields = ['sku', 'name', 'unit_of_measure']
    
    for field in required_fields:
        if field not in product_data:
            raise ValueError(f"Missing required field: {field}")
    
    product = api.post('/products', data=product_data)
    print(f"Product created: {product['id']}")
    return product

# Usage
new_product = create_product({
    'sku': 'LAPTOP-001',
    'name': 'Dell Latitude 5420',
    'unit_of_measure': 'pcs',
    'cost_price': 45000.00,
    'selling_price': 55000.00,
    'tax_rate': 18.00,
    'status': 'active'
})
```

### Create Sales Order

```python
def create_sales_order(order_data: Dict) -> Dict:
    """Create a new sales order"""
    order = api.post('/orders', data=order_data)
    print(f"Order created: {order['so_number']}")
    return order

# Usage
new_order = create_sales_order({
    'customer_id': 'customer-uuid',
    'warehouse_id': 'warehouse-uuid',
    'order_date': '2024-01-15',
    'delivery_date': '2024-01-20',
    'shipping_address': {
        'street': '123 Main St',
        'city': 'Mumbai',
        'state': 'Maharashtra',
        'postal_code': '400001',
        'country': 'India'
    },
    'items': [
        {
            'product_id': 'product-uuid',
            'quantity': 2,
            'unit_price': 55000.00,
            'tax_rate': 18.00
        }
    ]
})
```

### Batch Operations

```python
def batch_create_products(products: List[Dict]) -> List[Dict]:
    """Create multiple products"""
    created_products = []
    
    for product_data in products:
        try:
            product = create_product(product_data)
            created_products.append(product)
        except Exception as e:
            print(f"Failed to create product {product_data.get('sku')}: {e}")
    
    return created_products

# Usage
products_to_create = [
    {'sku': 'PROD-001', 'name': 'Product 1', 'unit_of_measure': 'pcs'},
    {'sku': 'PROD-002', 'name': 'Product 2', 'unit_of_measure': 'pcs'},
    {'sku': 'PROD-003', 'name': 'Product 3', 'unit_of_measure': 'pcs'},
]

created = batch_create_products(products_to_create)
print(f"Created {len(created)} products")
```

---

## PHP

### Setup

```bash
composer require guzzlehttp/guzzle
```

### API Client

```php
<?php

require 'vendor/autoload.php';

use GuzzleHttp\Client;
use GuzzleHttp\Exception\RequestException;

class DukaaOnAPI {
    private $client;
    private $baseUrl;
    
    public function __construct($baseUrl, $sessionToken) {
        $this->baseUrl = $baseUrl;
        $this->client = new Client([
            'base_uri' => $baseUrl,
            'headers' => [
                'Content-Type' => 'application/json',
                'Authorization' => 'Bearer ' . $sessionToken
            ]
        ]);
    }
    
    private function request($method, $endpoint, $options = []) {
        try {
            $response = $this->client->request($method, $endpoint, $options);
            $data = json_decode($response->getBody(), true);
            
            if (!$data['success']) {
                throw new Exception($data['error']);
            }
            
            return $data['data'];
        } catch (RequestException $e) {
            if ($e->hasResponse()) {
                $response = $e->getResponse();
                $statusCode = $response->getStatusCode();
                
                if ($statusCode === 401) {
                    throw new Exception('Authentication required');
                } elseif ($statusCode === 403) {
                    throw new Exception('Insufficient permissions');
                } elseif ($statusCode === 429) {
                    throw new Exception('Rate limit exceeded');
                }
            }
            
            throw $e;
        }
    }
    
    public function get($endpoint, $params = []) {
        return $this->request('GET', $endpoint, ['query' => $params]);
    }
    
    public function post($endpoint, $data) {
        return $this->request('POST', $endpoint, ['json' => $data]);
    }
    
    public function put($endpoint, $data) {
        return $this->request('PUT', $endpoint, ['json' => $data]);
    }
    
    public function delete($endpoint) {
        return $this->request('DELETE', $endpoint);
    }
}

// Initialize API client
$api = new DukaaOnAPI(
    'https://api.dukaon.com/v1',
    $_ENV['SESSION_TOKEN']
);
```

### List Products

```php
function listProducts($api, $status = 'active', $limit = 50) {
    $products = $api->get('/products', [
        'status' => $status,
        'limit' => $limit
    ]);
    
    echo "Found " . count($products) . " products\n";
    return $products;
}

// Usage
$products = listProducts($api, 'active', 100);
foreach ($products as $product) {
    echo $product['sku'] . ": " . $product['name'] . "\n";
}
```

### Create Product

```php
function createProduct($api, $productData) {
    $requiredFields = ['sku', 'name', 'unit_of_measure'];
    
    foreach ($requiredFields as $field) {
        if (!isset($productData[$field])) {
            throw new Exception("Missing required field: $field");
        }
    }
    
    $product = $api->post('/products', $productData);
    echo "Product created: " . $product['id'] . "\n";
    return $product;
}

// Usage
$newProduct = createProduct($api, [
    'sku' => 'LAPTOP-001',
    'name' => 'Dell Latitude 5420',
    'unit_of_measure' => 'pcs',
    'cost_price' => 45000.00,
    'selling_price' => 55000.00,
    'tax_rate' => 18.00,
    'status' => 'active'
]);
```

---

## Java

### Setup (Maven)

```xml
<dependencies>
    <dependency>
        <groupId>com.squareup.okhttp3</groupId>
        <artifactId>okhttp</artifactId>
        <version>4.12.0</version>
    </dependency>
    <dependency>
        <groupId>com.google.code.gson</groupId>
        <artifactId>gson</artifactId>
        <version>2.10.1</version>
    </dependency>
</dependencies>
```

### API Client

```java
import okhttp3.*;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import java.io.IOException;

public class DukaaOnAPI {
    private final OkHttpClient client;
    private final String baseUrl;
    private final String sessionToken;
    private final Gson gson;
    
    public DukaaOnAPI(String baseUrl, String sessionToken) {
        this.baseUrl = baseUrl;
        this.sessionToken = sessionToken;
        this.client = new OkHttpClient();
        this.gson = new Gson();
    }
    
    private JsonObject request(String method, String endpoint, String jsonBody) 
            throws IOException {
        RequestBody body = jsonBody != null 
            ? RequestBody.create(jsonBody, MediaType.parse("application/json"))
            : null;
        
        Request request = new Request.Builder()
            .url(baseUrl + endpoint)
            .method(method, body)
            .addHeader("Content-Type", "application/json")
            .addHeader("Authorization", "Bearer " + sessionToken)
            .build();
        
        try (Response response = client.newCall(request).execute()) {
            if (!response.isSuccessful()) {
                if (response.code() == 401) {
                    throw new IOException("Authentication required");
                } else if (response.code() == 403) {
                    throw new IOException("Insufficient permissions");
                } else if (response.code() == 429) {
                    throw new IOException("Rate limit exceeded");
                }
                throw new IOException("Request failed: " + response.code());
            }
            
            String responseBody = response.body().string();
            JsonObject jsonResponse = gson.fromJson(responseBody, JsonObject.class);
            
            if (!jsonResponse.get("success").getAsBoolean()) {
                throw new IOException(jsonResponse.get("error").getAsString());
            }
            
            return jsonResponse.getAsJsonObject("data");
        }
    }
    
    public JsonObject get(String endpoint) throws IOException {
        return request("GET", endpoint, null);
    }
    
    public JsonObject post(String endpoint, Object data) throws IOException {
        String jsonBody = gson.toJson(data);
        return request("POST", endpoint, jsonBody);
    }
}
```

### Create Product

```java
public class Product {
    private String sku;
    private String name;
    private String unitOfMeasure;
    private Double costPrice;
    private Double sellingPrice;
    private Double taxRate;
    private String status;
    
    // Constructors, getters, setters...
}

// Usage
DukaaOnAPI api = new DukaaOnAPI(
    "https://api.dukaon.com/v1",
    System.getenv("SESSION_TOKEN")
);

Product product = new Product();
product.setSku("LAPTOP-001");
product.setName("Dell Latitude 5420");
product.setUnitOfMeasure("pcs");
product.setCostPrice(45000.00);
product.setSellingPrice(55000.00);
product.setTaxRate(18.00);
product.setStatus("active");

JsonObject result = api.post("/products", product);
System.out.println("Product created: " + result.get("id").getAsString());
```

---

## cURL

### List Products

```bash
curl -X GET "https://api.dukaon.com/v1/products?status=active&limit=50" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```

### Create Product

```bash
curl -X POST "https://api.dukaon.com/v1/products" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \
  -d '{
    "sku": "LAPTOP-001",
    "name": "Dell Latitude 5420",
    "unit_of_measure": "pcs",
    "cost_price": 45000.00,
    "selling_price": 55000.00,
    "tax_rate": 18.00,
    "status": "active"
  }'
```

### Create Sales Order

```bash
curl -X POST "https://api.dukaon.com/v1/orders" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \
  -d '{
    "customer_id": "customer-uuid",
    "warehouse_id": "warehouse-uuid",
    "order_date": "2024-01-15",
    "shipping_address": {
      "street": "123 Main St",
      "city": "Mumbai",
      "state": "Maharashtra",
      "postal_code": "400001",
      "country": "India"
    },
    "items": [
      {
        "product_id": "product-uuid",
        "quantity": 2,
        "unit_price": 55000.00,
        "tax_rate": 18.00
      }
    ]
  }'
```

### Transfer Inventory

```bash
curl -X POST "https://api.dukaon.com/v1/inventory/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_SESSION_TOKEN" \
  -d '{
    "product_id": "product-uuid",
    "from_warehouse_id": "warehouse1-uuid",
    "to_warehouse_id": "warehouse2-uuid",
    "quantity": 10,
    "notes": "Restocking warehouse 2"
  }'
```

---

## Best Practices

### 1. Error Handling

Always implement proper error handling:

```typescript
try {
  const result = await apiCall()
} catch (error) {
  if (error.code === 'AUTHENTICATION_ERROR') {
    // Redirect to login
  } else if (error.code === 'RATE_LIMIT_EXCEEDED') {
    // Implement backoff
  } else {
    // Log and show user-friendly message
  }
}
```

### 2. Retry Logic

Implement exponential backoff for transient errors:

```typescript
async function retryWithBackoff(fn, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn()
    } catch (error) {
      if (i === maxRetries - 1) throw error
      await new Promise(resolve => 
        setTimeout(resolve, Math.pow(2, i) * 1000)
      )
    }
  }
}
```

### 3. Request Caching

Cache responses to reduce API calls:

```typescript
const cache = new Map()

async function cachedFetch(url, ttl = 300000) {
  const cached = cache.get(url)
  if (cached && cached.expires > Date.now()) {
    return cached.data
  }
  
  const data = await fetch(url).then(r => r.json())
  cache.set(url, { data, expires: Date.now() + ttl })
  return data
}
```

### 4. Batch Operations

Group multiple operations when possible:

```typescript
// Instead of multiple single requests
const products = await Promise.all(
  productIds.map(id => fetch(`/api/v1/products/${id}`))
)

// Use bulk endpoint (when available)
const products = await fetch('/api/v1/products/bulk', {
  method: 'POST',
  body: JSON.stringify({ ids: productIds })
})
```

## Support

For code examples in other languages or frameworks:
- Email: api-support@dukaon.com
- GitHub: https://github.com/dukaon/erp-api-examples
- Documentation: https://docs.dukaon.com/api/examples
