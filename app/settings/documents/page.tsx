'use client';

/**
 * Document Settings Page
 * 
 * Manages document categories, tags, and templates
 * Requirements: 12.4
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Tabs,
  Tab,
  Paper,
  Button,
  Grid,
  Card,
  CardContent,
  CardActions,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Label as LabelIcon,
  Category as CategoryIcon,
  Description as DescriptionIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { createClient } from '@/lib/supabase';
import { DocumentCategoryService } from '@/lib/services/document';
import { DocumentTagService } from '@/lib/services/document-tags';
import { DocumentTemplateService } from '@/lib/services/document-templates';
import { DocumentCategory, DocumentTag, DocumentTemplate } from '@/types/erp';
import toast from 'react-hot-toast';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`document-tabpanel-${index}`}
      aria-labelledby={`document-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function DocumentSettingsPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const supabase = createClient();
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);

  // Categories
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [categoryDialog, setCategoryDialog] = useState(false);
  const [editingCategory, setEditingCategory] = useState<DocumentCategory | null>(null);

  // Tags
  const [tags, setTags] = useState<DocumentTag[]>([]);
  const [tagDialog, setTagDialog] = useState(false);
  const [editingTag, setEditingTag] = useState<DocumentTag | null>(null);

  // Templates
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);

  // Services
  const categoryService = new DocumentCategoryService(supabase);
  const tagService = new DocumentTagService(supabase);
  const templateService = new DocumentTemplateService(supabase);

  useEffect(() => {
    if (sellerId) {
      loadData();
    }
  }, [sellerId]);

  const loadData = async () => {
    if (!sellerId) return;
    
    try {
      setLoading(true);
      const [categoriesData, tagsData, templatesData] = await Promise.all([
        categoryService.getCategoriesByCompany(sellerId),
        tagService.getTagsByCompany(sellerId),
        templateService.getTemplatesByCompany(sellerId),
      ]);

      setCategories(categoriesData);
      setTags(tagsData);
      setTemplates(templatesData);
    } catch (error) {
      console.error('Failed to load document settings:', error);
      toast.error('Failed to load document settings');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  // Category handlers
  const handleSaveCategory = async (categoryData: Partial<DocumentCategory>) => {
    if (!sellerId) return;
    
    try {
      if (editingCategory) {
        await categoryService.update(editingCategory.id, categoryData);
        toast.success('Category updated successfully');
      } else {
        await categoryService.create({
          ...categoryData,
          company_id: sellerId,
        });
        toast.success('Category created successfully');
      }
      setCategoryDialog(false);
      setEditingCategory(null);
      loadData();
    } catch (error) {
      console.error('Failed to save category:', error);
      toast.error('Failed to save category');
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (!confirm('Are you sure you want to delete this category?')) return;

    try {
      await categoryService.delete(categoryId);
      toast.success('Category deleted successfully');
      loadData();
    } catch (error) {
      console.error('Failed to delete category:', error);
      toast.error('Failed to delete category');
    }
  };

  // Tag handlers
  const handleSaveTag = async (tagData: Partial<DocumentTag>) => {
    if (!sellerId) return;
    
    try {
      if (editingTag) {
        await tagService.updateTag(editingTag.id, {
          name: tagData.name,
          color: tagData.color,
          description: tagData.description,
        });
        toast.success('Tag updated successfully');
      } else {
        await tagService.createTag(
          sellerId,
          tagData.name!,
          tagData.color,
          tagData.description
        );
        toast.success('Tag created successfully');
      }
      setTagDialog(false);
      setEditingTag(null);
      loadData();
    } catch (error) {
      console.error('Failed to save tag:', error);
      toast.error('Failed to save tag');
    }
  };

  const handleDeleteTag = async (tagId: string) => {
    if (!confirm('Are you sure you want to delete this tag?')) return;

    try {
      await tagService.deleteTag(tagId);
      toast.success('Tag deleted successfully');
      loadData();
    } catch (error) {
      console.error('Failed to delete tag:', error);
      toast.error('Failed to delete tag');
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="lg">
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          Document Settings
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Manage document categories, tags, and templates
        </Typography>
      </Box>

      <Paper sx={{ width: '100%' }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="document settings tabs">
          <Tab icon={<CategoryIcon />} label="Categories" />
          <Tab icon={<LabelIcon />} label="Tags" />
          <Tab icon={<DescriptionIcon />} label="Templates" />
        </Tabs>

        {/* Categories Tab */}
        <TabPanel value={tabValue} index={0}>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="h6">Document Categories</Typography>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingCategory(null);
                setCategoryDialog(true);
              }}
            >
              Add Category
            </Button>
          </Box>

          <Grid container spacing={2}>
            {categories.map((category) => (
              <Grid item xs={12} sm={6} md={4} key={category.id}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: 1,
                          backgroundColor: category.color || '#ccc',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          mr: 2,
                        }}
                      >
                        <Typography variant="h6" color="white">
                          {category.icon || '📁'}
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="h6">{category.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {category.code}
                        </Typography>
                      </Box>
                    </Box>
                    <Typography variant="body2" color="text.secondary">
                      {category.description}
                    </Typography>
                    {category.is_system_category && (
                      <Chip label="System" size="small" sx={{ mt: 1 }} />
                    )}
                  </CardContent>
                  <CardActions>
                    <IconButton
                      size="small"
                      onClick={() => {
                        setEditingCategory(category);
                        setCategoryDialog(true);
                      }}
                    >
                      <EditIcon />
                    </IconButton>
                    {!category.is_system_category && (
                      <IconButton
                        size="small"
                        onClick={() => handleDeleteCategory(category.id)}
                      >
                        <DeleteIcon />
                      </IconButton>
                    )}
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>

        {/* Tags Tab */}
        <TabPanel value={tabValue} index={1}>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="h6">Document Tags</Typography>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setEditingTag(null);
                setTagDialog(true);
              }}
            >
              Add Tag
            </Button>
          </Box>

          <Grid container spacing={2}>
            {tags.map((tag) => (
              <Grid item xs={12} sm={6} md={4} key={tag.id}>
                <Card>
                  <CardContent>
                    <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                      <Chip
                        label={tag.name}
                        sx={{
                          backgroundColor: tag.color || '#ccc',
                          color: 'white',
                          mr: 1,
                        }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        Used {tag.usage_count} times
                      </Typography>
                    </Box>
                    {tag.description && (
                      <Typography variant="body2" color="text.secondary">
                        {tag.description}
                      </Typography>
                    )}
                  </CardContent>
                  <CardActions>
                    <IconButton
                      size="small"
                      onClick={() => {
                        setEditingTag(tag);
                        setTagDialog(true);
                      }}
                    >
                      <EditIcon />
                    </IconButton>
                    <IconButton size="small" onClick={() => handleDeleteTag(tag.id)}>
                      <DeleteIcon />
                    </IconButton>
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>

        {/* Templates Tab */}
        <TabPanel value={tabValue} index={2}>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="h6">Document Templates</Typography>
            <Button variant="contained" startIcon={<AddIcon />}>
              Upload Template
            </Button>
          </Box>

          <Alert severity="info" sx={{ mb: 2 }}>
            Templates allow you to quickly create documents with predefined formats.
          </Alert>

          <Grid container spacing={2}>
            {templates.map((template) => (
              <Grid item xs={12} sm={6} md={4} key={template.id}>
                <Card>
                  <CardContent>
                    <Typography variant="h6">{template.name}</Typography>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                      {template.description}
                    </Typography>
                    <Chip label={template.category || 'General'} size="small" />
                  </CardContent>
                  <CardActions>
                    <Button size="small">Use Template</Button>
                    <IconButton size="small">
                      <EditIcon />
                    </IconButton>
                    <IconButton size="small">
                      <DeleteIcon />
                    </IconButton>
                  </CardActions>
                </Card>
              </Grid>
            ))}
          </Grid>
        </TabPanel>
      </Paper>

      {/* Category Dialog */}
      <CategoryDialog
        open={categoryDialog}
        category={editingCategory}
        onClose={() => {
          setCategoryDialog(false);
          setEditingCategory(null);
        }}
        onSave={handleSaveCategory}
      />

      {/* Tag Dialog */}
      <TagDialog
        open={tagDialog}
        tag={editingTag}
        onClose={() => {
          setTagDialog(false);
          setEditingTag(null);
        }}
        onSave={handleSaveTag}
      />
    </Container>
  );
}

// Category Dialog Component
function CategoryDialog({
  open,
  category,
  onClose,
  onSave,
}: {
  open: boolean;
  category: DocumentCategory | null;
  onClose: () => void;
  onSave: (data: Partial<DocumentCategory>) => void;
}) {
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    description: '',
    icon: '',
    color: '#2196F3',
  });

  useEffect(() => {
    if (category) {
      setFormData({
        code: category.code,
        name: category.name,
        description: category.description || '',
        icon: category.icon || '',
        color: category.color || '#2196F3',
      });
    } else {
      setFormData({
        code: '',
        name: '',
        description: '',
        icon: '',
        color: '#2196F3',
      });
    }
  }, [category]);

  const handleSubmit = () => {
    onSave(formData);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{category ? 'Edit Category' : 'Add Category'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
          <TextField
            label="Code"
            value={formData.code}
            onChange={(e) => setFormData({ ...formData, code: e.target.value })}
            required
            disabled={category?.is_system_category}
          />
          <TextField
            label="Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />
          <TextField
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            multiline
            rows={2}
          />
          <TextField
            label="Icon"
            value={formData.icon}
            onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
            helperText="Material-UI icon name or emoji"
          />
          <TextField
            label="Color"
            type="color"
            value={formData.color}
            onChange={(e) => setFormData({ ...formData, color: e.target.value })}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSubmit} variant="contained">
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// Tag Dialog Component
function TagDialog({
  open,
  tag,
  onClose,
  onSave,
}: {
  open: boolean;
  tag: DocumentTag | null;
  onClose: () => void;
  onSave: (data: Partial<DocumentTag>) => void;
}) {
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    color: '#2196F3',
  });

  useEffect(() => {
    if (tag) {
      setFormData({
        name: tag.name,
        description: tag.description || '',
        color: tag.color || '#2196F3',
      });
    } else {
      setFormData({
        name: '',
        description: '',
        color: '#2196F3',
      });
    }
  }, [tag]);

  const handleSubmit = () => {
    onSave(formData);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{tag ? 'Edit Tag' : 'Add Tag'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
          <TextField
            label="Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
          />
          <TextField
            label="Description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            multiline
            rows={2}
          />
          <TextField
            label="Color"
            type="color"
            value={formData.color}
            onChange={(e) => setFormData({ ...formData, color: e.target.value })}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSubmit} variant="contained">
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
