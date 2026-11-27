
output "ec2_instance_id" {
  description = "EC2 instance ID"
  value       = aws_instance.app.id
}

output "ec2_public_ip" {
  description = "Public IP address of Shelf Rakshak"
  value       = aws_instance.app.public_ip
}

output "application_url" {
  description = "Shelf Rakshak website URL"
  value       = "http://${aws_instance.app.public_ip}"
}

output "aws_region" {
  description = "AWS deployment region"
  value       = var.aws_region
}

output "ebs_volume_id" {
  description = "Persistent EBS data volume ID"
  value       = aws_ebs_volume.data.id
}

output "security_group_id" {
  description = "Application security group ID"
  value       = aws_security_group.app.id
}
