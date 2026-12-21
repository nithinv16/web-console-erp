/**
 * Employee Service
 * Handles all employee management operations including CRUD, hierarchy, and search
 */

import { createClient } from '@/lib/supabase';
import type { Employee } from '@/types/erp';
import { escapeOrValue } from '@/lib/utils/postgrest';

const supabase = createClient();

export interface EmployeeFilters {
  company_id?: string;
  department_id?: string;
  status?: 'active' | 'inactive' | 'terminated' | 'on_leave';
  search?: string;
  manager_id?: string;
  employment_type?: 'full_time' | 'part_time' | 'contract' | 'intern' | 'consultant';
}

export interface EmployeeHierarchy {
  id: string;
  employee_code: string;
  full_name: string;
  position: string | null;
  level: number;
}

export interface DirectReport {
  id: string;
  employee_code: string;
  full_name: string;
  position: string | null;
  email: string | null;
  phone: string | null;
  status: string;
}

export interface EmployeeDocument {
  id: string;
  employee_id: string;
  document_type: string;
  document_name: string;
  file_url: string;
  upload_date: string;
  expiry_date?: string;
  is_verified: boolean;
}

export interface OrganizationalNode {
  id: string;
  employee_code: string;
  first_name: string;
  last_name: string;
  position: string | null;
  email: string | null;
  profile_photo_url: string | null;
  manager_id: string | null;
  children?: OrganizationalNode[];
}

class EmployeeService {
  /**
   * Get all employees with optional filters
   */
  async getEmployees(filters: EmployeeFilters = {}) {
    try {
      let query = supabase
        .from('employees')
        .select(`
          *,
          department:departments(id, name),
          manager:employees!employees_manager_id_fkey(id, first_name, last_name, employee_code)
        `)
        .order('first_name', { ascending: true });

      if (filters.company_id) {
        query = query.eq('company_id', filters.company_id);
      }

      if (filters.department_id) {
        query = query.eq('department_id', filters.department_id);
      }

      if (filters.status) {
        query = query.eq('status', filters.status);
      }

      if (filters.manager_id) {
        query = query.eq('manager_id', filters.manager_id);
      }

      if (filters.employment_type) {
        query = query.eq('employment_type', filters.employment_type);
      }

      if (filters.search) {
        query = query.or(
          `first_name.ilike.%${escapeOrValue(filters.search)}%,last_name.ilike.%${escapeOrValue(filters.search)}%,employee_code.ilike.%${escapeOrValue(filters.search)}%,email.ilike.%${escapeOrValue(filters.search)}%`
        );
      }

      const { data, error } = await query;

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching employees:', error);
      throw error;
    }
  }

  /**
   * Get employee by ID
   */
  async getEmployeeById(id: string) {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select(`
          *,
          department:departments(id, name, code),
          manager:employees!employees_manager_id_fkey(id, first_name, last_name, employee_code, position),
          user:auth.users(id, email)
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching employee:', error);
      throw error;
    }
  }

  /**
   * Create a new employee
   */
  async createEmployee(employee: Partial<Employee>) {
    try {
      const { data, error } = await supabase
        .from('employees')
        .insert([employee])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error creating employee:', error);
      throw error;
    }
  }

  /**
   * Update an employee
   */
  async updateEmployee(id: string, updates: Partial<Employee>) {
    try {
      const { data, error } = await supabase
        .from('employees')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error updating employee:', error);
      throw error;
    }
  }

  /**
   * Delete an employee (soft delete by setting status to terminated)
   */
  async deleteEmployee(id: string) {
    try {
      const { data, error } = await supabase
        .from('employees')
        .update({ 
          status: 'terminated',
          termination_date: new Date().toISOString().split('T')[0]
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error deleting employee:', error);
      throw error;
    }
  }

  /**
   * Get employee hierarchy (reporting chain)
   */
  async getEmployeeHierarchy(employeeId: string): Promise<EmployeeHierarchy[]> {
    try {
      const { data, error } = await supabase
        .rpc('get_employee_hierarchy', { employee_id: employeeId });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching employee hierarchy:', error);
      throw error;
    }
  }

  /**
   * Get direct reports for a manager
   */
  async getDirectReports(managerId: string): Promise<DirectReport[]> {
    try {
      const { data, error } = await supabase
        .rpc('get_direct_reports', { manager_id: managerId });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching direct reports:', error);
      throw error;
    }
  }

  /**
   * Get all subordinates (recursive)
   */
  async getAllSubordinates(managerId: string) {
    try {
      const { data, error } = await supabase
        .rpc('get_all_subordinates', { manager_id: managerId });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching subordinates:', error);
      throw error;
    }
  }

  /**
   * Get organizational chart data
   */
  async getOrganizationalChart(companyId: string): Promise<OrganizationalNode[]> {
    try {
      // Get all active employees
      const { data: employees, error } = await supabase
        .from('employees')
        .select('id, employee_code, first_name, last_name, position, email, profile_photo_url, manager_id')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .order('first_name');

      if (error) throw error;

      // Build tree structure
      const employeeMap = new Map<string, OrganizationalNode>();
      const rootNodes: OrganizationalNode[] = [];

      // First pass: create all nodes
      employees?.forEach((emp: any) => {
        employeeMap.set(emp.id, {
          ...emp,
          children: []
        });
      });

      // Second pass: build hierarchy
      employees?.forEach((emp: any) => {
        const node = employeeMap.get(emp.id);
        if (node) {
          if (emp.manager_id && employeeMap.has(emp.manager_id)) {
            const parent = employeeMap.get(emp.manager_id);
            if (parent) {
              if (!parent.children) parent.children = [];
              parent.children.push(node);
            }
          } else {
            // No manager = root node
            rootNodes.push(node);
          }
        }
      });

      return rootNodes;
    } catch (error) {
      console.error('Error fetching organizational chart:', error);
      throw error;
    }
  }

  /**
   * Search employees
   */
  async searchEmployees(companyId: string, searchTerm: string) {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select(`
          id,
          employee_code,
          first_name,
          last_name,
          email,
          phone,
          position,
          status,
          profile_photo_url,
          department:departments(name)
        `)
        .eq('company_id', companyId)
        .or(
          `first_name.ilike.%${escapeOrValue(searchTerm)}%,last_name.ilike.%${escapeOrValue(searchTerm)}%,employee_code.ilike.%${escapeOrValue(searchTerm)}%,email.ilike.%${escapeOrValue(searchTerm)}%,position.ilike.%${escapeOrValue(searchTerm)}%`
        )
        .limit(20);

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error searching employees:', error);
      throw error;
    }
  }

  /**
   * Get employee documents
   */
  async getEmployeeDocuments(employeeId: string): Promise<EmployeeDocument[]> {
    try {
      const { data, error } = await supabase
        .from('employee_documents')
        .select('*')
        .eq('employee_id', employeeId)
        .order('upload_date', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching employee documents:', error);
      throw error;
    }
  }

  /**
   * Upload employee document
   */
  async uploadEmployeeDocument(
    employeeId: string,
    companyId: string,
    file: File,
    documentType: string,
    documentName: string,
    expiryDate?: string
  ) {
    try {
      // Upload file to Supabase Storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${employeeId}/${documentType}_${Date.now()}.${fileExt}`;
      const filePath = `employee-documents/${fileName}`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('documents')
        .getPublicUrl(filePath);

      // Save document record
      const { data, error } = await supabase
        .from('employee_documents')
        .insert([{
          company_id: companyId,
          employee_id: employeeId,
          document_type: documentType,
          document_name: documentName,
          file_url: publicUrl,
          file_size: file.size,
          mime_type: file.type,
          expiry_date: expiryDate,
          upload_date: new Date().toISOString().split('T')[0]
        }])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error uploading employee document:', error);
      throw error;
    }
  }

  /**
   * Delete employee document
   */
  async deleteEmployeeDocument(documentId: string, fileUrl: string) {
    try {
      // Extract file path from URL
      const urlParts = fileUrl.split('/');
      const filePath = urlParts.slice(urlParts.indexOf('employee-documents')).join('/');

      // Delete from storage
      const { error: storageError } = await supabase.storage
        .from('documents')
        .remove([filePath]);

      if (storageError) console.error('Error deleting file from storage:', storageError);

      // Delete record
      const { error } = await supabase
        .from('employee_documents')
        .delete()
        .eq('id', documentId);

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error deleting employee document:', error);
      throw error;
    }
  }

  /**
   * Get employee statistics
   */
  async getEmployeeStatistics(companyId: string) {
    try {
      const { data: employees, error } = await supabase
        .from('employees')
        .select('status, employment_type, department_id')
        .eq('company_id', companyId);

      if (error) throw error;

      const stats = {
        total: employees?.length || 0,
        active: employees?.filter((e: any) => e.status === 'active').length || 0,
        inactive: employees?.filter((e: any) => e.status === 'inactive').length || 0,
        terminated: employees?.filter((e: any) => e.status === 'terminated').length || 0,
        on_leave: employees?.filter((e: any) => e.status === 'on_leave').length || 0,
        by_employment_type: {
          full_time: employees?.filter((e: any) => e.employment_type === 'full_time').length || 0,
          part_time: employees?.filter((e: any) => e.employment_type === 'part_time').length || 0,
          contract: employees?.filter((e: any) => e.employment_type === 'contract').length || 0,
          intern: employees?.filter((e: any) => e.employment_type === 'intern').length || 0,
          consultant: employees?.filter((e: any) => e.employment_type === 'consultant').length || 0,
        }
      };

      return stats;
    } catch (error) {
      console.error('Error fetching employee statistics:', error);
      throw error;
    }
  }

  /**
   * Generate next employee code
   */
  async generateEmployeeCode(companyId: string): Promise<string> {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('employee_code')
        .eq('company_id', companyId)
        .order('employee_code', { ascending: false })
        .limit(1);

      if (error) throw error;

      if (!data || data.length === 0) {
        return 'EMP001';
      }

      // Extract number from last code and increment
      const lastCode = data[0].employee_code;
      const match = lastCode.match(/\d+$/);
      if (match) {
        const number = parseInt(match[0]) + 1;
        return `EMP${number.toString().padStart(3, '0')}`;
      }

      return 'EMP001';
    } catch (error) {
      console.error('Error generating employee code:', error);
      return 'EMP001';
    }
  }
}

export const employeeService = new EmployeeService();
