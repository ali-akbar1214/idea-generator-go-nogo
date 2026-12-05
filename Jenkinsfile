pipeline {
    agent any
    environment {
        TAG = "${env.GIT_COMMIT ? env.GIT_COMMIT.take(7) : 'local'}"
    }
    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }
        stage('Build') {
            steps {
                sh "docker build -f services/verdict/Dockerfile -t registry/verdict:${TAG} ."
            }
        }
        stage('Push') {
            steps {
                sh "bash ./scripts/push_images.sh ${TAG}"
            }
        }
        stage('Deploy') {
            steps {
                sh "kubectl set image deploy/verdict verdict=registry/verdict:${TAG} -n idea-validator"
            }
        }
        stage('Smoke') {
            steps {
                sh "bash ./scripts/smoke_test.sh"
            }
        }
        stage('Eval') {
            when { triggeredBy 'TimerTrigger' }
            steps {
                sh "kubectl apply -f k8s/eval-job.yaml -n idea-validator && bash ./scripts/check_eval.sh"
            }
        }
    }
    post {
        failure {
            echo 'Pipeline failed, nothing promoted'
        }
    }
}
