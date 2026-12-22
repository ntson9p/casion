#!/usr/bin/env node
/** For apps that start the server themselves, such as Claude Desktop and Claude Code. */
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { createServer } from './server.ts'

serveStdio(createServer)
