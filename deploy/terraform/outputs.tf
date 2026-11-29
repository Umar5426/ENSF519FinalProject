output "public_ip" {
  value = aws_instance.application.public_ip
}

output "instance_id" {
  value = aws_instance.application.id
}

output "docker_url" {
  value = format("http://%s:8080", aws_instance.application.public_ip)
}

output "kubernetes_url" {
  value = format("http://%s:30080", aws_instance.application.public_ip)
}
