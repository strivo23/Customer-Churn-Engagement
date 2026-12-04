"""Bounded page-number pagination for prediction history."""

from rest_framework.pagination import PageNumberPagination


class PredictionHistoryPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
