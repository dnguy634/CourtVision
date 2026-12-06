# AWS's official Lambda image for Python 3.12 (Amazon Linux + Lambda runtime)
FROM public.ecr.aws/lambda/python:3.12

# LightGBM needs this system library on Linux
RUN dnf install -y libgomp && dnf clean all

# 1. Install libraries first. Docker caches this step, so later rebuilds
#    that only change our code skip the slow install.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt --target "${LAMBDA_TASK_ROOT}"

# 2. Copy our code and the trained models
COPY src/ml ${LAMBDA_TASK_ROOT}/ml
COPY models ${LAMBDA_TASK_ROOT}/models

# 3. Tell Lambda which function to call: file ml/handler.py, function handler
CMD ["ml.handler.handler"]