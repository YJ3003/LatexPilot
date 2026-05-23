# LatexPilot

**LatexPilot** is an AI-powered copilot for LaTeX documents. It is designed to help users create compilable LaTeX code from scratch and fix errors in existing LaTeX documents. The application leverages Google's Gemini AI to provide intelligent, actionable fixes for compilation errors and quality reviews.

### Features
* **Repair Mode (`/repair`)**: A speculative reasoning engine that analyzes LaTeX errors and suggests safe and context-aware fixes. Features full Project Awareness (VFS) and semantic safety guards.
* **Create Mode (`/create`)**: Planned functionality for generating LaTeX code from natural language.
* **Quality Analysis**: AI-powered text and layout analysis to detect syntax, layout issues, and writing quality problems.

---

## Getting Started

Follow these steps to set up and run the project locally on your machine.

### Prerequisites

You need the following dependencies installed on your system before running the project:
* **[Node.js](https://nodejs.org/) & npm**: Required to run the Next.js frontend and API.
* **[Docker Desktop](https://www.docker.com/products/docker-desktop/)**: Required for compiling LaTeX code safely via the `texlive/texlive` image.
* **Google Gemini API Key**: Required for the AI-assisted fix engine and quality reviews. You can obtain one from [Google AI Studio](https://aistudio.google.com/).

### Installation

1. **Install Node Dependencies**
   Navigate to the project root and install the required npm packages:
   ```bash
   npm install
   ```

2. **Pull Required Docker Images**
   Make sure Docker Desktop is running, then pull the `texlive` image required for LaTeX compilation:
   ```bash
   docker pull texlive/texlive
   ```

3. **Configure Environment Variables**
   Create a `.env.local` file in the root directory if it does not exist already, and add your Google API Key:
   ```env
   GOOGLE_API_KEY=your_actual_api_key_here
   ```

### Running the Application

1. **Start the Development Server**
   Start the Next.js development server:
   ```bash
   npm run dev
   ```

2. **Open the App**
   Open your browser and navigate to [http://localhost:3000](http://localhost:3000) to start using LatexPilot.

## Architecture

This Next.js 16 (App Router) app uses an integrated `@google/generative-ai` SDK stack alongside `@monaco-editor/react`. LaTeX compilation happens inside a Docker container using a secure proxy endpoint built purely in TypeScript. Uses a Virtual File System to resolve arbitrary multi-file structures.
