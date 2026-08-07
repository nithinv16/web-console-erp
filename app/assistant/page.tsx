// @ts-nocheck
'use client';

/**
 * AI Assistant Page
 * 
 * Main page for AI conversational assistant
 */

import React, { useState } from 'react';
import {
  Container,
  Grid,
  Paper,
  Typography,
  Box,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  Divider,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Chat as ChatIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import ChatInterface from '@/components/assistant/ChatInterface';

interface Conversation {
  conversationId: string;
  lastMessage: string;
  lastMessageAt: string;
}

export default function AssistantPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  // Load conversations on mount
  React.useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/assistant/conversations');
      const data = await response.json();
      
      if (data.conversations) {
        setConversations(data.conversations);
      }
    } catch (error) {
      console.error('Failed to load conversations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleNewConversation = () => {
    setSelectedConversation(undefined);
  };

  const handleSelectConversation = (conversationId: string) => {
    setSelectedConversation(conversationId);
  };

  const handleDeleteConversation = async (conversationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    try {
      await fetch(`/api/assistant/history?conversationId=${conversationId}`, {
        method: 'DELETE',
      });
      
      setConversations((prev) => prev.filter((c) => c.conversationId !== conversationId));
      
      if (selectedConversation === conversationId) {
        setSelectedConversation(undefined);
      }
    } catch (error) {
      console.error('Failed to delete conversation:', error);
    }
  };

  const handleConversationChange = (conversationId: string) => {
    setSelectedConversation(conversationId);
    loadConversations();
  };

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          AI Assistant
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Get intelligent help with your business operations
        </Typography>
      </Box>

      <Grid container spacing={3} sx={{ height: 'calc(100vh - 200px)' }}>
        {/* Conversations Sidebar */}
        <Grid item xs={12} md={3}>
          <Paper
            elevation={3}
            sx={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                p: 2,
                borderBottom: 1,
                borderColor: 'divider',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Typography variant="h6">Conversations</Typography>
              <Tooltip title="New conversation">
                <IconButton size="small" onClick={handleNewConversation}>
                  <AddIcon />
                </IconButton>
              </Tooltip>
            </Box>

            <List sx={{ flex: 1, overflowY: 'auto', p: 0 }}>
              {conversations.length === 0 && (
                <Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
                  <Typography variant="body2">
                    No conversations yet. Start a new one!
                  </Typography>
                </Box>
              )}

              {conversations.map((conversation) => (
                <React.Fragment key={conversation.conversationId}>
                  <ListItem
                    disablePadding
                    secondaryAction={
                      <IconButton
                        edge="end"
                        size="small"
                        onClick={(e) => handleDeleteConversation(conversation.conversationId, e)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    }
                  >
                    <ListItemButton
                      selected={selectedConversation === conversation.conversationId}
                      onClick={() => handleSelectConversation(conversation.conversationId)}
                    >
                      <ListItemIcon>
                        <ChatIcon />
                      </ListItemIcon>
                      <ListItemText
                        primary={conversation.lastMessage.substring(0, 50) + '...'}
                        secondary={new Date(conversation.lastMessageAt).toLocaleDateString()}
                        primaryTypographyProps={{
                          noWrap: true,
                          variant: 'body2',
                        }}
                        secondaryTypographyProps={{
                          variant: 'caption',
                        }}
                      />
                    </ListItemButton>
                  </ListItem>
                  <Divider />
                </React.Fragment>
              ))}
            </List>
          </Paper>
        </Grid>

        {/* Chat Interface */}
        <Grid item xs={12} md={9}>
          <ChatInterface
            conversationId={selectedConversation}
            onConversationChange={handleConversationChange}
          />
        </Grid>
      </Grid>
    </Container>
  );
}
