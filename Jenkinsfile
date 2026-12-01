// Declarative Jenkins pipeline definition
pipeline {
    // Run on any available Jenkins agent (machine)
    agent any

    // Environment variables available to every stage
    environment {
        // Injects GROQ_API_KEY securely from Jenkins Credentials (Secret text with ID "GROQ_API_KEY")
        GROQ_API_KEY = credentials('GROQ_API_KEY')
        // Tell Playwright it is running in CI (enables forbidOnly, 2 workers)
        CI = 'true'
    }

    // The ordered list of stages
    stages {
        // Stage 1: install packages and browser
        stage('1. Install Node & Playwright Dependencies') {
            steps {
                // `bat` runs a Windows command: install npm packages
                bat 'npm install'
                // Download the Chromium browser for Playwright
                bat 'npx playwright install chromium'
            }
        }

        // Stage 2: run the AI tests
        stage('2. Run Playwright Agentic AI Tests') {
            steps {
                // Run seadwellers.spec.ts in desktop Chrome, one test at a time
                bat 'npx playwright test tests/seadwellers.spec.ts --project=chromium --workers=1'
            }
        }
    }

    // Actions after all stages
    post {
        // Run whether the build passed or failed
        always {
            // Saves the Playwright HTML report and failure screenshots in Jenkins (no error if empty)
            archiveArtifacts artifacts: 'playwright-report/**, test-results/**', allowEmptyArchive: true
        }
    }
}
