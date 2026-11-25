pipeline {
    agent any

    environment {
        // Injects GROQ_API_KEY securely from Jenkins Credentials
        GROQ_API_KEY = credentials('GROQ_API_KEY')
        CI = 'true'
    }

    stages {
        stage('1. Install Node & Playwright Dependencies') {
            steps {
                bat 'npm install'
                bat 'npx playwright install chromium'
            }
        }

        stage('2. Run Playwright Agentic AI Tests') {
            steps {
                bat 'npx playwright test tests/seadwellers.spec.ts --project=chromium --workers=1'
            }
        }
    }

    post {
        always {
            // Saves the Playwright HTML report and failure screenshots in Jenkins
            archiveArtifacts artifacts: 'playwright-report/**, test-results/**', allowEmptyArchive: true
        }
    }
}
