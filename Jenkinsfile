pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 45, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '12', artifactNumToKeepStr: '6'))
    }

    triggers { githubPush() }

    parameters {
        booleanParam(name: 'DEPLOY', defaultValue: false, description: 'Deploy a Final-branch rehearsal. The main branch always runs the full deployment.')
    }

    environment {
        NEXT_TELEMETRY_DISABLED = '1'
        TF_IN_AUTOMATION = '1'
        TF_INPUT = '0'
        SELENIUM_IMAGE = 'selenium/standalone-chrome:latest'
    }

    stages {
        stage('GitHub webhook / checkout') {
            steps {
                script {
                    def checkoutDetails = checkout scm
                    env.GIT_BRANCH = checkoutDetails?.GIT_BRANCH ?: env.BRANCH_NAME ?: ''
                    if (!env.GIT_BRANCH) {
                        error('Git checkout did not report a source branch')
                    }
                    env.RELEASE_SHA = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG = env.RELEASE_SHA.take(12) + '-' + env.BUILD_NUMBER
                    env.RUN_NAME = ('ensf519-' + env.BUILD_TAG).toLowerCase().replaceAll('[^a-z0-9-]', '-').take(90)
                    env.DOCKERHUB_NAMESPACE = env.DOCKERHUB_NAMESPACE ?: 'umar5426'
                    env.AWS_REGION = env.AWS_REGION ?: 'us-east-1'
                    def sourceBranch = (env.GIT_BRANCH ?: env.BRANCH_NAME ?: '').replaceFirst('^origin/', '')
                    env.RUN_DEPLOYMENT = (params.DEPLOY || sourceBranch == 'main').toString()
                    currentBuild.description = env.RELEASE_SHA.take(12)
                    echo 'Trigger: ' + currentBuild.getBuildCauses().toString()
                    echo 'Source: ' + env.GIT_BRANCH + ' at ' + env.RELEASE_SHA
                    echo 'Deploy: ' + env.RUN_DEPLOYMENT
                }
                sh '''
                    set -eu
                    umask 077
                    mkdir -p .ci/logs .ci/reports
                    for tool in git node npm python3 docker curl; do command -v "$tool"; done
                    docker info > /dev/null
                    if [ "$RUN_DEPLOYMENT" = true ]; then
                        for tool in terraform ansible-playbook ssh-keygen; do command -v "$tool"; done
                        python3 - <<'PY'
import ipaddress
import os
import re

assert re.fullmatch(r"[a-z0-9][a-z0-9_-]{1,38}", os.environ["DOCKERHUB_NAMESPACE"]), "Invalid Docker Hub namespace"
assert re.fullmatch(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", os.getenv("TF_STATE_BUCKET", "")), "Set TF_STATE_BUCKET in Jenkins environment variables"
assert os.getenv("JENKINS_CIDR"), "Set JENKINS_CIDR in Jenkins environment variables"
network = ipaddress.ip_network(os.environ["JENKINS_CIDR"], strict=True)
assert network.version == 4 and network.prefixlen == 32, "Set JENKINS_CIDR to the Jenkins public IPv4 address with /32"
PY
                    fi
                '''
            }
        }

        stage('Build application') {
            steps {
                sh '''
                    set -eu
                    npm ci --no-audit --no-fund
                    python3 -m venv .venv
                    .venv/bin/pip install -r backend/requirements.txt selenium==4.38.0
                    .venv/bin/python -m compileall -q backend
                    npm run typecheck
                    API_UPSTREAM=http://127.0.0.1:18000 npm run build
                    cp -R public .next/standalone/
                    cp -R .next/static .next/standalone/.next/
                '''
            }
        }

        stage('Selenium browser tests') {
            steps {
                sh '''
                    set -eu
                    umask 077
                    cat > .ci/browser_checks.py <<'PY'
import os
import secrets
import time
import traceback
import unittest
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

BASE = os.getenv("BASE_URL", "http://127.0.0.1:13000").rstrip("/")
REPORTS = Path(".ci/reports")
REPORTS.mkdir(parents=True, exist_ok=True)


class StoreJourney(unittest.TestCase):
    def setUp(self):
        options = webdriver.ChromeOptions()
        arguments = ["--no-sandbox", "--disable-dev-shm-usage", "--window-size=1440,1100"]
        if os.getenv("HEADED") != "1":
            arguments.insert(0, "--headless=new")
        for argument in arguments:
            options.add_argument(argument)
        if os.getenv("CHROME_BINARY"):
            options.binary_location = os.environ["CHROME_BINARY"]
        if os.getenv("SELENIUM_URL"):
            self.browser = webdriver.Remote(command_executor=os.environ["SELENIUM_URL"], options=options)
        else:
            service = Service(os.environ["CHROMEDRIVER"]) if os.getenv("CHROMEDRIVER") else Service()
            self.browser = webdriver.Chrome(service=service, options=options)
        self.addCleanup(self.browser.quit)
        self.wait = WebDriverWait(self.browser, 25)
        self.email = "pipeline-" + secrets.token_hex(8) + "@example.com"
        self.password = "Demo519-" + secrets.token_urlsafe(20)

    def tearDown(self):
        self.browser.save_screenshot(str(REPORTS / (self._testMethodName + ".png")))

    def visible(self, selector):
        return self.wait.until(EC.visibility_of_element_located((By.CSS_SELECTOR, selector)))

    def click(self, selector):
        element = self.wait.until(EC.element_to_be_clickable((By.CSS_SELECTOR, selector)))
        self.browser.execute_script("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", element)
        element.click()

    def text_button(self, text):
        locator = (By.XPATH, "//button[contains(normalize-space(.), " + repr(text) + ")]")
        element = self.wait.until(EC.element_to_be_clickable(locator))
        self.browser.execute_script("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", element)
        element.click()

    def fill(self, selector, value):
        element = self.visible(selector)
        element.clear()
        element.send_keys(value)

    def register(self):
        self.browser.get(BASE + "/account")
        self.text_button("Sign in or create an account")
        self.text_button("Create an account")
        self.fill('input[name="name"]', "Pipeline Customer")
        self.fill('input[name="email"]', self.email)
        self.fill('input[name="password"]', self.password)
        self.click('[role="dialog"] form button')
        self.wait.until(EC.invisibility_of_element_located((By.CSS_SELECTOR, '[role="dialog"]')))
        self.visible(".account-page h1")

    def add_pack(self):
        self.browser.get(BASE + "/products?slug=ridgeline-35")
        self.wait.until(EC.text_to_be_present_in_element((By.CSS_SELECTOR, ".product-detail h1"), "Ridgeline"))
        self.click(".add-to-bag-row > button.primary")
        self.visible(".bag-item")

    def test_01_catalog_search(self):
        self.browser.get(BASE + "/shop")
        self.visible(".product-card")
        self.click(".filter-toggle")
        self.fill('[aria-label="Search the collection"]', "Ridgeline")
        self.click('[aria-label="Apply search"]')
        self.wait.until(lambda b: len(b.find_elements(By.CSS_SELECTOR, ".product-card")) == 1)
        self.assertIn("Ridgeline 35L Pack", self.visible(".product-card").text)
        self.fill('[aria-label="Search the collection"]', "no-such-product-519")
        self.click('[aria-label="Apply search"]')
        self.wait.until(lambda b: not b.find_elements(By.CSS_SELECTOR, ".product-card"))
        self.assertIn("No gear", self.visible(".catalog-section .empty-state").text)

    def test_02_account_validation_and_signin(self):
        self.register()
        self.assertIn("Pipeline", self.visible(".account-page h1").text)
        self.click('[aria-label="Account menu"]')
        self.text_button("Sign out")
        self.wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, '[aria-label="Sign in"]')))
        self.browser.get(BASE + "/account")
        self.text_button("Sign in or create an account")
        self.fill('input[name="email"]', self.email)
        self.fill('input[name="password"]', "wrong-password")
        self.click('[role="dialog"] form button')
        self.assertTrue(self.visible('[role="dialog"] [role="alert"]').text)
        self.fill('input[name="password"]', self.password)
        self.click('[role="dialog"] form button')
        self.wait.until(EC.invisibility_of_element_located((By.CSS_SELECTOR, '[role="dialog"]')))
        self.browser.refresh()
        self.assertIn("Pipeline", self.visible(".account-page h1").text)

    def test_03_saved_cart_crud(self):
        self.register()
        self.add_pack()
        self.click('.bag-item [aria-label^="Increase "]')
        self.wait.until(lambda b: self.visible(".bag-item .quantity-control span").text == "2")
        self.click('[aria-label="Close dialog"]')
        self.browser.refresh()
        self.click('[aria-label^="Shopping bag,"]')
        self.assertEqual(self.visible(".bag-item .quantity-control span").text, "2")
        self.click('.bag-item [aria-label^="Decrease "]')
        self.wait.until(lambda b: self.visible(".bag-item .quantity-control span").text == "1")
        self.click('.bag-item [aria-label^="Remove "]')
        self.wait.until(lambda b: not b.find_elements(By.CSS_SELECTOR, ".bag-item"))
        self.assertTrue(self.visible(".bag-drawer .empty-state").text)

    def test_04_checkout_and_order_persistence(self):
        self.register()
        self.add_pack()
        self.text_button("Continue to checkout")
        self.visible(".checkout-form")
        self.fill('input[name="line1"]', "123 Demo Avenue")
        self.fill('input[name="city"]', "Calgary")
        self.fill('input[name="postal_code"]', "12345")
        self.assertFalse(self.browser.execute_script("return arguments[0].checkValidity();", self.browser.find_element(By.NAME, "postal_code")))
        self.fill('input[name="postal_code"]', "T2P 1J9")
        self.fill("#offer-code", "INVALID519")
        self.text_button("Apply")
        self.assertTrue(self.visible('.coupon-form [role="alert"]').text)
        self.fill("#offer-code", "TRAIL10")
        self.text_button("Apply")
        self.assertIn("TRAIL10", self.visible(".coupon-applied").text)
        self.visible(".discount-row")
        self.click(".checkout-submit")
        self.wait.until(EC.url_contains("/orders?id="))
        self.assertIn("Ridgeline", self.visible(".order-item").text)
        order_url = self.browser.current_url
        self.browser.refresh()
        self.assertIn("123 Demo Avenue", self.visible(".order-page").text)
        self.assertEqual(self.browser.current_url, order_url)
        self.browser.save_screenshot(str(REPORTS / "saved-order.png"))
        self.text_button("Cancel this order")
        self.text_button("Yes, cancel order")
        self.wait.until(lambda b: "cancelled" in self.visible(".order-page").text.lower())
        self.browser.refresh()
        self.assertIn("cancelled", self.visible(".order-page").text.lower())


class Results(unittest.TextTestResult):
    def startTest(self, test):
        super().startTest(test)
        self.started = time.monotonic()

    def addSuccess(self, test):
        super().addSuccess(test)
        self.record(test)

    def addFailure(self, test, error):
        super().addFailure(test, error)
        self.record(test, error)

    def addError(self, test, error):
        super().addError(test, error)
        self.record(test, error)

    def record(self, test, error=None):
        case = ET.SubElement(report, "testcase", classname="StoreJourney", name=test._testMethodName, time=str(time.monotonic() - self.started))
        if error:
            ET.SubElement(case, "failure", message=str(error[1])).text = "".join(traceback.format_exception(*error))


report = ET.Element("testsuite", name="Storefront Selenium")
suite = unittest.defaultTestLoader.loadTestsFromTestCase(StoreJourney)
result = unittest.TextTestRunner(verbosity=2, resultclass=Results).run(suite)
report.set("tests", str(result.testsRun))
report.set("failures", str(len(result.failures) + len(result.errors)))
ET.ElementTree(report).write(REPORTS / "selenium.xml", encoding="utf-8", xml_declaration=True)
raise SystemExit(0 if result.wasSuccessful() else 1)
PY
                    api_pid=
                    web_pid=
                    cleanup() {
                        docker rm -f "$RUN_NAME-selenium" > /dev/null 2>&1 || true
                        [ -z "$api_pid" ] || kill "$api_pid" 2>/dev/null || true
                        [ -z "$web_pid" ] || kill "$web_pid" 2>/dev/null || true
                    }
                    trap cleanup EXIT INT TERM
                    DATABASE_PATH="$WORKSPACE/.ci/browser.sqlite3" SITE_URL=http://127.0.0.1:13000 DEPLOY_COMMIT="$RELEASE_SHA" \
                        .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 18000 > .ci/logs/api.log 2>&1 &
                    api_pid=$!
                    PORT=13000 HOSTNAME=127.0.0.1 node .next/standalone/server.js > .ci/logs/web.log 2>&1 &
                    web_pid=$!
                    curl --fail --silent --retry 30 --retry-connrefused --retry-delay 2 --retry-max-time 90 http://127.0.0.1:13000/api/health
                    docker run --detach --name "$RUN_NAME-selenium" --network host --shm-size=2g "$SELENIUM_IMAGE"
                    .venv/bin/python - <<'PY'
import json
import time
import urllib.request

for attempt in range(60):
    try:
        with urllib.request.urlopen("http://127.0.0.1:4444/status", timeout=2) as response:
            if json.load(response)["value"]["ready"]:
                break
    except (OSError, ValueError):
        pass
    time.sleep(2)
else:
    raise SystemExit("Selenium did not become ready")
PY
                    BASE_URL=http://127.0.0.1:13000 SELENIUM_URL=http://127.0.0.1:4444 \
                        .venv/bin/python .ci/browser_checks.py
                '''
            }
        }

        stage('Docker image build and push') {
            when { expression { env.RUN_DEPLOYMENT == 'true' } }
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DOCKERHUB_USER', passwordVariable: 'DOCKERHUB_TOKEN')]) {
                    sh '''
                        set -eu
                        umask 077
                        export DOCKER_CONFIG="$WORKSPACE/.ci/registry"
                        mkdir -p "$DOCKER_CONFIG"
                        trap 'rm -rf "$DOCKER_CONFIG"' EXIT INT TERM
                        printf '%s' "$DOCKERHUB_TOKEN" | docker login --username "$DOCKERHUB_USER" --password-stdin
                        docker build --pull --build-arg DEPLOY_COMMIT="$RELEASE_SHA" -t "$DOCKERHUB_NAMESPACE/ensf519-web:$IMAGE_TAG" .
                        docker build --pull --build-arg DEPLOY_COMMIT="$RELEASE_SHA" -f backend/Dockerfile -t "$DOCKERHUB_NAMESPACE/ensf519-api:$IMAGE_TAG" .
                        docker build --pull -f deploy/Dockerfile -t "$DOCKERHUB_NAMESPACE/ensf519-gateway:$IMAGE_TAG" deploy
                        docker push "$DOCKERHUB_NAMESPACE/ensf519-web:$IMAGE_TAG"
                        docker push "$DOCKERHUB_NAMESPACE/ensf519-api:$IMAGE_TAG"
                        docker push "$DOCKERHUB_NAMESPACE/ensf519-gateway:$IMAGE_TAG"
                    '''
                }
            }
        }

        stage('Terraform server deployment') {
            when { expression { env.RUN_DEPLOYMENT == 'true' } }
            steps {
                withCredentials([
                    sshUserPrivateKey(credentialsId: 'ensf519-ssh', keyFileVariable: 'SSH_KEY')
                ]) {
                    sh '''
                        set -eu
                        umask 077
                        export TF_VAR_region="$AWS_REGION"
                        export TF_VAR_jenkins_cidr="$JENKINS_CIDR"
                        export TF_VAR_ssh_public_key="$(ssh-keygen -y -f "$SSH_KEY")"
                        terraform -chdir=deploy/terraform init -input=false \
                            -backend-config="bucket=$TF_STATE_BUCKET" \
                            -backend-config="region=$AWS_REGION" \
                            -backend-config="key=ensf519/final/terraform.tfstate" \
                            -backend-config="encrypt=true" -backend-config="use_lockfile=true"
                        terraform -chdir=deploy/terraform validate
                        terraform -chdir=deploy/terraform plan -input=false -out="$WORKSPACE/.ci/deployment.tfplan"
                        terraform -chdir=deploy/terraform apply -input=false "$WORKSPACE/.ci/deployment.tfplan"
                        terraform -chdir=deploy/terraform output -json > .ci/infrastructure.json
                        python3 - <<'PY'
import json
import os
from pathlib import Path

ip = json.loads(Path(".ci/infrastructure.json").read_text())["public_ip"]["value"]
release = {name + "_image": os.environ["DOCKERHUB_NAMESPACE"] + "/ensf519-" + name + ":" + os.environ["IMAGE_TAG"] for name in ("web", "api", "gateway")}
release.update(public_ip=ip, release_commit=os.environ["RELEASE_SHA"])
Path(".ci/release.json").write_text(json.dumps(release, indent=2))
Path(".ci/inventory.ini").write_text("[application]\\n" + ip + "\\n")
print("Docker demonstration: http://" + ip + ":8080")
print("Kubernetes storefront: http://" + ip + ":30080")
PY
                    '''
                }
            }
        }

        stage('Ansible server configuration') {
            when { expression { env.RUN_DEPLOYMENT == 'true' } }
            steps { script { runAnsible('deploy/ansible/configure.yml') } }
        }

        stage('Run application containers') {
            when { expression { env.RUN_DEPLOYMENT == 'true' } }
            steps { script { runAnsible('deploy/ansible/containers.yml') } }
        }

        stage('Kubernetes orchestration') {
            when { expression { env.RUN_DEPLOYMENT == 'true' } }
            steps {
                script { runAnsible('deploy/ansible/kubernetes.yml') }
                sh '''
                    set -eu
                    python3 - <<'PY'
import json
import urllib.request
from pathlib import Path

release = json.loads(Path(".ci/release.json").read_text())
for port in (8080, 30080):
    url = "http://" + release["public_ip"] + ":" + str(port) + "/api/health"
    with urllib.request.urlopen(url, timeout=15) as response:
        health = json.load(response)
    assert health["status"] == "ok", health
    assert health["commit"] == release["release_commit"][:12], health
    print(url, json.dumps(health))
Path(".ci/reports/deployment.json").write_text(json.dumps(release, indent=2))
PY
                '''
            }
        }
    }

    post {
        always {
            junit testResults: '.ci/reports/selenium.xml', allowEmptyResults: true
            archiveArtifacts artifacts: '.ci/reports/**,.ci/logs/**', allowEmptyArchive: true
            sh '''
                set +e
                [ -z "$RUN_NAME" ] || docker rm -f "$RUN_NAME-selenium" > /dev/null 2>&1
                rm -rf .ci
            '''
        }
        success { echo 'Finished. Check Selenium results, screenshots, and the deployment output for this commit.' }
        failure { echo 'Stopped at the failed stage. Later stages did not run; inspect the console and saved logs.' }
    }
}

def runAnsible(String playbook) {
    withCredentials([sshUserPrivateKey(credentialsId: 'ensf519-ssh', keyFileVariable: 'SSH_KEY', usernameVariable: 'SSH_USER')]) {
        withEnv(['ANSIBLE_PLAYBOOK=' + playbook]) {
            sh '''
                set -eu
                ansible-playbook -i .ci/inventory.ini --user "$SSH_USER" --private-key "$SSH_KEY" \
                    --ssh-common-args="-o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=$WORKSPACE/.ci/known_hosts" \
                    --extra-vars @.ci/release.json "$ANSIBLE_PLAYBOOK"
            '''
        }
    }
}

